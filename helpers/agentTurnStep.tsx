import { sql } from "./agentSql";
import { pushMessage, pushDone } from "./realtimePublish";
import { flootAi, FlootAiOutOfCreditsError } from "@floot/ai";
import { queueTask } from "@floot/queueTask";
import { buildConversationContext } from "./agentSystemInstructions";
import { getConversationSurface, getToolsForSurface, getSystemInstructionsForSurface, processToolCallForSurface } from "./agentSurfaces";
import { getHandoffGate } from "./agentHandoff";
import {
  cleanupDanglingToolCalls,
  getConversationHistory,
  tryDequeueAndProcess,
  checkAndInjectInterrupt,
  markConversationError,
  formatToolResultsHistory,
  toResponsesInput,
  toResponsesTools,
  fromResponsesOutput,
} from "./agentCoreUtils";
import { checkAndInjectMemoryUpdates } from "./checkAndInjectMemoryUpdates";

// Tool calls arrive here in OpenAI Chat Completions shape — { id, function: { name, arguments(string) } } —
// converted from the Responses function_call items by fromResponsesOutput.
// `arguments` is sometimes invalid JSON (stray unescaped backslashes), so on
// a parse failure we re-escape stray backslashes and retry once (mirrors
// sanitizeToolCallArgsInHistory) before giving up and falling back to {}.
function normalizeToolCall(call: any) {
  let input: any = {};
  const raw: string | undefined = call.function?.arguments;
  if (raw) {
    try {
      input = JSON.parse(raw);
    } catch {
      try {
        const repaired = raw.replace(/\\./gs, (m: string) =>
          '"\\/bfnrtu'.includes(m[1]) ? m : "\\" + m,
        );
        input = JSON.parse(repaired);
      } catch {
        console.error("Failed to parse tool arguments (after re-escape retry):", raw);
      }
    }
  }
  return { id: call.id, name: call.function?.name, input };
}

export async function agentTurnStep({
  conversationId,
  iteration,
}: {
  conversationId: number;
  iteration: number;
}) {
  // 1. Heartbeat (updated_at = now) so a reactivation can tell this turn ran.
  await sql`UPDATE agent_conversations SET updated_at = NOW() WHERE id = ${conversationId}`;

  // Resolve the immutable security surface once per turn. A human takeover can
  // race a queued turn, so the loop itself enforces the handoff mute as well.
  const surface = await getConversationSurface(conversationId);
  if ((await getHandoffGate(conversationId)) !== "ai") {
    await sql`UPDATE agent_conversations SET status = 'idle', updated_at = NOW() WHERE id = ${conversationId}`;
    return;
  }

  // 2. HALT (return WITHOUT re-queuing) if any async child is outstanding.
  //    The child's completion callback re-queues this step. Re-queuing here
  //    while a child runs would double-drive the conversation.
  //    Sub-skills add these tables: approvals, run_code.
  try {
    const halt = await sql`
      SELECT 1 FROM agent_pending_approvals
        WHERE conversation_id = ${conversationId} AND status = 'pending' LIMIT 1
    `;
    if (halt.length > 0) return;
  } catch { /* table added by floot-agents-telegram */ }

  // 3. Everything from here on (history/context build through the LLM call and
  //    persistence) is inside the main try so a failure in ANY of these steps —
  //    not just the LLM call — hits the catch and calls markConversationError,
  //    instead of leaving the conversation wedged in 'processing'.
  try {
    await cleanupDanglingToolCalls(conversationId);

    // The owner surface may use shared agent memory. Language-learning user
    // threads are isolated: never inject the owner's memory into a learner chat.
    if (surface === "owner") await checkAndInjectMemoryUpdates(conversationId);

    const { history, lastCompactionId, compactionItem, compactionSummary } =
      await getConversationHistory(conversationId);

    // Cached system context: rebuild only when missing or stale vs compaction.
    const convRows = await sql`
      SELECT context_snapshot, snapshot_compaction_id FROM agent_conversations WHERE id = ${conversationId}
    `;
    let contextSnapshot: string | null = surface === "owner" ? (convRows[0]?.context_snapshot ?? null) : "";
    const snapshotCompactionId = convRows[0]?.snapshot_compaction_id ?? 0;
    if (surface === "owner" && (!contextSnapshot || (lastCompactionId > 0 && lastCompactionId !== snapshotCompactionId))) {
      contextSnapshot = await buildConversationContext(conversationId);
      await sql`
        UPDATE agent_conversations
        SET context_snapshot = ${contextSnapshot}, snapshot_compaction_id = ${lastCompactionId}
        WHERE id = ${conversationId}
      `;
    }

    // 4. EXACTLY ONE LLM call, raced against a 600s timeout. Large-context
    // calls can legitimately take minutes; keep this under the Lambda budget
    // (900s minus tool-execution headroom).
    //
    // gpt-6-luna on the OpenAI Responses API. History
    // is stored in Chat Completions shape and converted here, both ways (see
    // agentCoreUtils). store:false + encrypted reasoning: OpenAI keeps nothing,
    // and the model's reasoning is replayed on the next step of a tool loop.
    // context_management: OpenAI compacts the context once input passes 200K
    // tokens (also under the 272K line above which Sol bills 2x input); the
    // compaction item is saved on this turn's row below and replayed first.
    // GPT-6 models refuse temperature / top_p; control depth with reasoning.effort.
    const LLM_TIMEOUT_MS = 600_000;
    const r: any = await Promise.race([
      flootAi.chat({
        model: "gpt-6-luna",
        instructions: getSystemInstructionsForSurface(surface) + "\n\n" + contextSnapshot,
        input: [
          ...(compactionItem ? [compactionItem] : []),
          ...(compactionSummary ? [{ role: "developer", content: compactionSummary }] : []),
          ...toResponsesInput(history),
        ],
        tools: toResponsesTools(getToolsForSurface(surface)),
        reasoning: { effort: "none" },
        max_output_tokens: 4000,
        store: false,
        include: ["reasoning.encrypted_content"],
        context_management: [{ type: "compaction", compact_threshold: 200000 }],
      } as any),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("LLM call timed out after 10 minutes.")), LLM_TIMEOUT_MS),
      ),
    ]);

    // 5. INVARIANT 2 — re-read status AFTER the slow call. If a stop/reactivate
    //    flipped it away from 'processing', abort WITHOUT persisting.
    const statusRows = await sql`SELECT status FROM agent_conversations WHERE id = ${conversationId}`;
    if (statusRows[0]?.status !== "processing") {
      console.log(`Turn aborted: conversation ${conversationId} status=${statusRows[0]?.status}`);
      return;
    }

    if (!Array.isArray(r.output)) throw new Error("No output returned from model");
    const turn = fromResponsesOutput(r.output);

    const textOutput = turn.text;
    const rawToolCalls = turn.toolCalls;
    const normalizedToolCalls = rawToolCalls.map(normalizeToolCall);
    // Some models emit complete_exchange — rename to end_conversation_round.
    for (const c of normalizedToolCalls) {
      if (c.name === "complete_exchange") c.name = "end_conversation_round";
    }

    // Persist the assistant turn as ONE row + push it (coarse, one row per turn).
    // When OpenAI compacted this call, THIS row is the compaction marker: the
    // item stands for everything sent before it, so later loads replay
    // [compactionItem, this row, rows after it] (getConversationHistory, id >= marker).
    const insertedRows = await sql`
      INSERT INTO agent_messages (conversation_id, role, text, thinking, tool_calls, history_items, has_compaction, metadata)
      VALUES (
        ${conversationId}, 'model', ${textOutput || null}, ${turn.thinking},
        ${normalizedToolCalls.length ? sql.json(normalizedToolCalls as any) : null},
        ${sql.json([{ role: "assistant", content: textOutput || null,
          ...(turn.reasoningItems.length ? { reasoning_items: turn.reasoningItems } : {}),
          ...(rawToolCalls.length ? { tool_calls: rawToolCalls } : {}) }] as any)},
        ${turn.compactionItem !== null},
        ${turn.compactionItem ? sql.json({ compactionItem: turn.compactionItem, compactionCoversTurn: turn.compactionCoversTurn } as any) : null}
      )
      RETURNING *
    `;
    const insertedModelMsg = insertedRows[0];
    await pushMessage(conversationId, insertedModelMsg);

    // 6a. NO tool calls -> the loop ENDS. Go idle, signal done, drain any queue.
    if (normalizedToolCalls.length === 0) {
      await sql`UPDATE agent_conversations SET status = 'idle', updated_at = NOW() WHERE id = ${conversationId}`;
      await pushDone(conversationId);
      await tryDequeueAndProcess(conversationId);
      return;
    }

    // 6b. Tool calls present. (Dangerous/async tools — run_code,
    //     approvals — are partitioned out and HALT the loop in their sub-skills.
    //     This core path runs regular tools in parallel and re-queues.)
    const executedResults = await Promise.all(
      normalizedToolCalls.map((call: any) => processToolCallForSurface(call, conversationId, surface)),
    );
    const resultHistoryItems = formatToolResultsHistory(executedResults);

    const toolRows = await sql`
      INSERT INTO agent_messages (conversation_id, role, tool_results, history_items)
      VALUES (${conversationId}, 'tool', ${sql.json(executedResults as any)}, ${sql.json(resultHistoryItems as any)})
      RETURNING *
    `;
    await pushMessage(conversationId, toolRows[0]);

    await checkAndInjectInterrupt(conversationId);

    // INVARIANT 1 — re-queue the NEXT turn. iteration is informational.
    await queueTask("agentBackgroundStep", { conversationId, iteration: iteration + 1 });
  } catch (error) {
    if (error instanceof FlootAiOutOfCreditsError) {
      await markConversationError(conversationId, "AI features are temporarily unavailable. Please check credits.");
    } else {
      console.error("Agent turn error:", String((error as any)?.message || error));
      await markConversationError(conversationId, String((error as any)?.message || error));
    }
  }
}
