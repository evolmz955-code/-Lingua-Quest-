import React, { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, Pause, Play, Plus, SkipBack, SkipForward, Square, Volume2 } from "lucide-react";
import { Button } from "./Button";
import PdfLearningImporter from "./PdfLearningImporter";
import InteractiveSpanishText from "./InteractiveSpanishText";
import styles from "./StoryLibrary.module.css";
import { speakLocalSpanish, stopLocalSpanish, pauseLocalSpanish, resumeLocalSpanish, isNaturalSpanishVoiceEnabled } from "../helpers/localSpeech";

export type StorySentence = { es: string; fa: string };
export type Story = { id: string; title: string; level: "A1" | "A2" | "B1" | "B2"; summary: string; sentences: StorySentence[] };

const starterStories: Story[] = [
  { id: "story-a1", title: "Una mañana en Madrid", level: "A1", summary: "یک صبح ساده در مادرید؛ سلام‌و‌احوال‌پرسی، کافه و مسیر روزانه", sentences: [
    { es: "Marta vive en Madrid.", fa: "مارتا در مادرید زندگی می‌کند." },
    { es: "Cada mañana se levanta a las siete.", fa: "او هر صبح ساعت هفت از خواب بیدار می‌شود." },
    { es: "Desayuna pan con tomate y bebe un café con leche.", fa: "نان با گوجه می‌خورد و قهوه با شیر می‌نوشد." },
    { es: "Después, camina hasta la estación de metro.", fa: "بعد از آن تا ایستگاه مترو پیاده می‌رود." },
    { es: "Hoy hace sol y Marta está contenta.", fa: "امروز هوا آفتابی است و مارتا خوشحال است." },
  ] },
  { id: "story-a2", title: "El cuadro desaparecido", level: "A2", summary: "تابلویی که در یک گالری کوچک ناپدید می‌شود", sentences: [
    { es: "Lucía trabaja en una pequeña galería de arte.", fa: "لوسیا در یک گالری هنری کوچک کار می‌کند." },
    { es: "Una tarde, llega temprano para preparar una exposición.", fa: "یک بعدازظهر، او زود می‌رسد تا نمایشگاهی را آماده کند." },
    { es: "De repente, se da cuenta de que falta un cuadro.", fa: "ناگهان متوجه می‌شود که یک تابلو کم است." },
    { es: "Busca por todas las salas, pero no lo encuentra.", fa: "در همهٔ سالن‌ها می‌گردد، اما آن را پیدا نمی‌کند." },
    { es: "Al final, descubre el cuadro detrás de una cortina.", fa: "در نهایت، تابلو را پشت یک پرده پیدا می‌کند." },
    { es: "Se ríe y llama a su compañero para contárselo.", fa: "می‌خندد و به همکارش زنگ می‌زند تا ماجرا را تعریف کند." },
  ] },
  { id: "story-b1", title: "La librería de la plaza", level: "B1", summary: "کتاب‌فروشی قدیمی و تصمیمی که زندگی صاحبش را تغییر می‌دهد", sentences: [
    { es: "En una plaza tranquila había una librería que casi nadie visitaba.", fa: "در میدانی آرام، کتاب‌فروشی‌ای بود که تقریباً هیچ‌کس به آن سر نمی‌زد." },
    { es: "Su dueño, Andrés, pensaba cerrarla porque las ventas habían bajado mucho.", fa: "صاحبش، آندرس، قصد داشت آن را تعطیل کند چون فروش بسیار کم شده بود." },
    { es: "Sin embargo, una estudiante le propuso organizar lecturas abiertas cada viernes.", fa: "با این حال، دانشجویی به او پیشنهاد کرد هر جمعه دورهمی‌های کتاب‌خوانی آزاد برگزار کند." },
    { es: "Al principio, Andrés dudó, aunque decidió probar durante un mes.", fa: "آندرس در ابتدا تردید داشت، بااین‌حال تصمیم گرفت یک ماه امتحان کند." },
    { es: "Poco a poco, la librería se llenó de voces, ideas y nuevos amigos.", fa: "کم‌کم کتاب‌فروشی پر از صدا، ایده و دوستان تازه شد." },
    { es: "Andrés comprendió que a veces un lugar solo necesita una nueva oportunidad.", fa: "آندرس فهمید که گاهی یک مکان فقط به فرصتی دوباره نیاز دارد." },
  ] },
  { id: "story-b2", title: "El mapa de las estrellas", level: "B2", summary: "روایتی آرام دربارهٔ حافظه، انتخاب و آسمان شب", sentences: [
    { es: "Durante años, Elena había observado las estrellas desde la azotea de su abuela.", fa: "النا سال‌ها از پشت‌بام خانهٔ مادربزرگش به ستاره‌ها نگاه کرده بود." },
    { es: "Aquel lugar conservaba recuerdos que no aparecían en ninguna fotografía.", fa: "آن مکان خاطراتی را در خود نگه داشته بود که در هیچ عکسی دیده نمی‌شدند." },
    { es: "Cuando recibió la noticia de que la casa iba a venderse, sintió que perdía algo más que un edificio.", fa: "وقتی خبر فروش خانه را شنید، احساس کرد چیزی فراتر از یک ساختمان را از دست می‌دهد." },
    { es: "Su abuela le había dejado un cuaderno lleno de dibujos y anotaciones astronómicas.", fa: "مادربزرگش دفترچه‌ای پر از طراحی‌ها و یادداشت‌های نجومی برایش گذاشته بود." },
    { es: "Al leerlo, Elena descubrió que cada constelación estaba vinculada a una historia familiar.", fa: "النا با خواندن آن فهمید که هر صورت فلکی به داستانی خانوادگی پیوند خورده است." },
    { es: "Decidió digitalizar el cuaderno para compartirlo, sin renunciar al valor de aquellas páginas gastadas.", fa: "تصمیم گرفت دفترچه را دیجیتالی کند تا آن را به اشتراک بگذارد، بی‌آنکه از ارزش آن صفحه‌های فرسوده چشم‌پوشی کند." },
    { es: "Esa noche volvió a la azotea y comprendió que recordar también puede ser una forma de avanzar.", fa: "آن شب دوباره به پشت‌بام رفت و فهمید که به‌یادآوردن نیز می‌تواند راهی برای پیش‌رفتن باشد." },
  ] },
  { id: "classic-a1-princess", title: "La princesa y el guisante", level: "A1", summary: "بازنویسی آموزشی از قصهٔ کلاسیک هانس کریستیان آندرسن", sentences: [
    { es: "Una noche de lluvia, una joven llamó a la puerta de un castillo.", fa: "یک شب بارانی، دختر جوانی درِ قلعه‌ای را زد." },
    { es: "Dijo que era una princesa y pidió un lugar donde dormir.", fa: "گفت که شاهزاده است و جایی برای خوابیدن خواست." },
    { es: "La reina preparó una cama con muchos colchones.", fa: "ملکه تختی با تشک‌های فراوان آماده کرد." },
    { es: "Debajo de todos puso un pequeño guisante.", fa: "زیر همهٔ آن‌ها یک نخود کوچک گذاشت." },
    { es: "Por la mañana, la joven dijo que casi no había dormido.", fa: "صبح، دختر جوان گفت که تقریباً نتوانسته بخوابد." },
    { es: "La reina sonrió y comprendió que era una princesa muy sensible.", fa: "ملکه لبخند زد و فهمید که او شاهزاده‌ای بسیار حساس است." },
  ] },
  { id: "classic-a2-bremen", title: "Los músicos de Bremen", level: "A2", summary: "بازنویسی آموزشی از افسانهٔ برادران گریم دربارهٔ دوستی و همکاری", sentences: [
    { es: "Un burro viejo ya no podía trabajar en la granja.", fa: "الاغ پیری دیگر نمی‌توانست در مزرعه کار کند." },
    { es: "Decidió viajar a Bremen para convertirse en músico.", fa: "تصمیم گرفت به برمن سفر کند تا موسیقی‌دان شود." },
    { es: "Por el camino encontró a un perro, un gato y un gallo.", fa: "در راه با یک سگ، یک گربه و یک خروس روبه‌رو شد." },
    { es: "Los cuatro animales se hicieron amigos y siguieron juntos.", fa: "چهار حیوان با هم دوست شدند و به راهشان ادامه دادند." },
    { es: "Al anochecer vieron una casa iluminada en el bosque.", fa: "هنگام غروب خانه‌ای روشن را در جنگل دیدند." },
    { es: "Dentro había unos ladrones que estaban cenando.", fa: "داخل خانه چند دزد مشغول شام خوردن بودند." },
    { es: "Los animales hicieron tanto ruido que los ladrones huyeron.", fa: "حیوانات آن‌قدر سروصدا کردند که دزدها فرار کردند." },
    { es: "Desde entonces vivieron en la casa y nunca volvieron a estar solos.", fa: "از آن روز در خانه زندگی کردند و دیگر هرگز تنها نماندند." },
  ] },
  { id: "classic-b1-ugly-duckling", title: "El patito feo", level: "B1", summary: "بازنویسی آموزشی از داستان هانس کریستیان آندرسن دربارهٔ پذیرفتن خود", sentences: [
    { es: "En una granja tranquila, una pata esperaba la llegada de sus huevos.", fa: "در مزرعه‌ای آرام، یک اردک ماده منتظر بیرون آمدن جوجه‌هایش بود." },
    { es: "Cuando se abrieron, todos los patitos eran amarillos excepto uno, grande y gris.", fa: "وقتی تخم‌ها باز شدند، همهٔ جوجه‌ها زرد بودند به‌جز یکی که بزرگ و خاکستری بود." },
    { es: "Los demás animales se burlaban de él, así que decidió marcharse.", fa: "حیوانات دیگر مسخره‌اش می‌کردند، برای همین تصمیم گرفت آنجا را ترک کند." },
    { es: "Durante el invierno buscó refugio y aprendió a resistir el frío.", fa: "در طول زمستان پناهگاهی پیدا کرد و یاد گرفت در برابر سرما دوام بیاورد." },
    { es: "Un día vio unos cisnes en el lago y sintió una extraña admiración.", fa: "روزی چند قو را در دریاچه دید و احساس تحسین عجیبی کرد." },
    { es: "Al mirarse en el agua, descubrió que él también era un cisne.", fa: "وقتی خودش را در آب نگاه کرد، فهمید که او هم یک قو است." },
    { es: "Por primera vez dejó de esconderse y nadó hacia los demás.", fa: "برای نخستین بار دست از پنهان شدن برداشت و به‌سوی بقیه شنا کرد." },
    { es: "Comprendió que no había nacido feo; simplemente aún no había encontrado su lugar.", fa: "فهمید که زشت به دنیا نیامده بود؛ فقط هنوز جای خودش را پیدا نکرده بود." },
  ] },
  { id: "classic-b2-snow-queen", title: "La reina de las nieves", level: "B2", summary: "بازنویسی آموزشی از داستان آندرسن؛ روایتی دربارهٔ وفاداری، شجاعت و امید", sentences: [
    { es: "Una noche, un fragmento de un espejo mágico cayó del cielo y cambió la mirada de quienes lo recibían.", fa: "شبی تکه‌ای از آینه‌ای جادویی از آسمان افتاد و نگاه کسانی را که به آن آلوده می‌شدند تغییر داد." },
    { es: "Cuando un trozo alcanzó a Kay, el mundo empezó a parecerle frío y desagradable.", fa: "وقتی تکه‌ای از آن به کِی رسید، دنیا در نظرش سرد و ناخوشایند شد." },
    { es: "La reina de las nieves lo llevó a su palacio, donde el tiempo parecía haberse detenido.", fa: "ملکهٔ برف او را به قصرش برد؛ جایی که انگار زمان در آن متوقف شده بود." },
    { es: "Gerda, su amiga, emprendió un largo viaje para encontrarlo, aunque nadie creía que pudiera regresar con él.", fa: "گردا، دوستش، برای پیدا کردن او سفری طولانی آغاز کرد، هرچند هیچ‌کس باور نداشت بتواند او را برگرداند." },
    { es: "En el camino recibió ayuda de personas y animales que reconocieron su determinación.", fa: "در راه از انسان‌ها و حیواناتی کمک گرفت که ارادهٔ او را می‌دیدند." },
    { es: "Cuando por fin encontró a Kay, él apenas recordaba su antigua vida.", fa: "وقتی سرانجام کِی را پیدا کرد، او به‌سختی زندگی گذشته‌اش را به یاد می‌آورد." },
    { es: "Gerda lloró, y sus lágrimas derritieron el hielo que le rodeaba el corazón.", fa: "گردا گریه کرد و اشک‌هایش یخی را که قلب او را احاطه کرده بود آب کرد." },
    { es: "Juntos abandonaron el palacio y descubrieron que la primavera había vuelto.", fa: "آن دو با هم قصر را ترک کردند و فهمیدند که بهار بازگشته است." },
  ] },
  { id: "classic-a1-rana", title: "El príncipe rana", level: "A1", summary: "بازنویسی سادهٔ افسانهٔ برادران گریم؛ تمرین توصیف و فعل‌های روزمره", sentences: [
    { es: "Una princesa juega con una pelota dorada junto a un pozo.", fa: "شاهزاده‌ای کنار چاه با یک توپ طلایی بازی می‌کند." },
    { es: "De repente, la pelota cae al agua.", fa: "ناگهان توپ داخل آب می‌افتد." },
    { es: "Una rana sale del pozo y le ofrece ayuda.", fa: "قورباغه‌ای از چاه بیرون می‌آید و به او کمک پیشنهاد می‌کند." },
    { es: "La rana pide comer con ella y sentarse a su lado.", fa: "قورباغه می‌خواهد با او غذا بخورد و کنارش بنشیند." },
    { es: "La princesa acepta, pero después se marcha al castillo.", fa: "شاهزاده قبول می‌کند، اما بعد به قصر برمی‌گردد." },
    { es: "La rana llega a la puerta y recuerda la promesa.", fa: "قورباغه به در می‌رسد و قول شاهزاده را یادآوری می‌کند." },
    { es: "La princesa aprende que debe cumplir su palabra.", fa: "شاهزاده یاد می‌گیرد که باید به قولش عمل کند." },
  ] },
  { id: "classic-a2-fosforos", title: "La pequeña vendedora de fósforos", level: "A2", summary: "بازآفرینی آموزشی از قصهٔ آندرسن؛ دربارهٔ زمستان، امید و مهربانی", sentences: [
    { es: "En una noche muy fría, una niña caminaba por las calles con una caja de fósforos.", fa: "در شبی بسیار سرد، دختری با جعبه‌ای کبریت در خیابان‌ها راه می‌رفت." },
    { es: "Quería venderlos, pero nadie se detenía a comprar.", fa: "می‌خواست آن‌ها را بفروشد، اما هیچ‌کس برای خرید نمی‌ایستاد." },
    { es: "La niña tenía frío y no quería volver a casa sin dinero.", fa: "دختر سردش بود و نمی‌خواست بدون پول به خانه برگردد." },
    { es: "Encendió un fósforo para calentarse las manos.", fa: "برای گرم کردن دست‌هایش یک کبریت روشن کرد." },
    { es: "En la pequeña llama imaginó una habitación cálida y una mesa llena de comida.", fa: "در شعلهٔ کوچک، اتاقی گرم و میزی پر از غذا را تصور کرد." },
    { es: "Encendió otro y recordó la sonrisa de su abuela.", fa: "کبریت دیگری روشن کرد و لبخند مادربزرگش را به یاد آورد." },
    { es: "A la mañana siguiente, una vecina la encontró y pidió ayuda para ella.", fa: "صبح روز بعد، همسایه‌ای او را پیدا کرد و برای کمک به او درخواست کمک کرد." },
    { es: "La historia nos recuerda que nadie debería pasar el invierno sin cuidado ni compañía.", fa: "این داستان یادآوری می‌کند که هیچ‌کس نباید زمستان را بدون مراقبت و همراهی بگذراند." },
  ] },
  { id: "classic-b1-aladino", title: "Aladino y la lámpara maravillosa", level: "B1", summary: "بازآفرینی آزاد از یکی از قصه‌های هزارویک‌شب؛ با واژگان ماجراجویی و آرزو", sentences: [
    { es: "Aladino era un joven que vivía con su madre en una ciudad llena de mercados.", fa: "علاءالدین جوانی بود که با مادرش در شهری پر از بازار زندگی می‌کرد." },
    { es: "Un día, un extraño le prometió riquezas si lo ayudaba a encontrar una lámpara antigua.", fa: "روزی غریبه‌ای در ازای کمک برای پیدا کردن چراغی قدیمی، به او وعدهٔ ثروت داد." },
    { es: "Aladino entró en una cueva y descubrió objetos brillantes por todas partes.", fa: "علاءالدین وارد غاری شد و همه‌جا اشیای درخشان پیدا کرد." },
    { es: "Encontró la lámpara, pero el hombre se negó a ayudarle a salir antes de recibirla.", fa: "چراغ را پیدا کرد، اما مرد حاضر نشد پیش از گرفتن آن به او برای بیرون آمدن کمک کند." },
    { es: "Al frotarla por accidente, apareció un genio dispuesto a conceder deseos.", fa: "وقتی تصادفی چراغ را مالید، غولی ظاهر شد که آماده بود آرزوها را برآورده کند." },
    { es: "Aladino comprendió que el poder podía resolver problemas, pero también atraer peligros.", fa: "علاءالدین فهمید که قدرت می‌تواند مشکلات را حل کند، اما خطرهایی هم به همراه بیاورد." },
    { es: "Con inteligencia y la ayuda de sus amigos, consiguió proteger a su familia.", fa: "با هوش و کمک دوستانش توانست از خانواده‌اش محافظت کند." },
    { es: "Al final, aprendió que sus decisiones valían más que los tesoros.", fa: "در پایان یاد گرفت که تصمیم‌هایش از گنج‌ها ارزشمندترند." },
  ] },
  { id: "classic-b2-emperador", title: "El traje nuevo del emperador", level: "B2", summary: "بازآفرینی آموزشی از قصهٔ آندرسن؛ دربارهٔ فشار اجتماعی و صداقت", sentences: [
    { es: "Un emperador preocupado por su apariencia gastaba casi todo el dinero en ropa nueva.", fa: "امپراتوری که نگران ظاهرش بود، تقریباً تمام پولش را خرج لباس‌های تازه می‌کرد." },
    { es: "Un día llegaron dos sastres que aseguraron poder crear una tela extraordinaria.", fa: "روزی دو خیاط آمدند و ادعا کردند می‌توانند پارچه‌ای خارق‌العاده ببافند." },
    { es: "Afirmaban que solo las personas inteligentes y adecuadas podían verla.", fa: "ادعا می‌کردند فقط افراد باهوش و شایسته می‌توانند آن را ببینند." },
    { es: "Nadie quería admitir que no veía nada, por miedo a parecer incapaz.", fa: "هیچ‌کس نمی‌خواست اعتراف کند چیزی نمی‌بیند، چون می‌ترسید ناتوان به نظر برسد." },
    { es: "El emperador tampoco dijo la verdad y decidió desfilar con aquel traje invisible.", fa: "امپراتور هم حقیقت را نگفت و تصمیم گرفت با آن لباس نامرئی رژه برود." },
    { es: "La multitud aplaudía, aunque muchas personas empezaban a dudar.", fa: "جمعیت دست می‌زد، هرچند بسیاری از مردم کم‌کم شک می‌کردند." },
    { es: "Entonces, una niña señaló al emperador y preguntó por qué iba vestido así.", fa: "ناگهان دختربچه‌ای به امپراتور اشاره کرد و پرسید چرا این‌طور لباس پوشیده است." },
    { es: "Su pregunta rompió el silencio y todos comprendieron que habían fingido por miedo.", fa: "پرسش او سکوت را شکست و همه فهمیدند که از ترس تظاهر کرده‌اند." },
    { es: "Desde aquel día, algunos aprendieron que decir la verdad exige valor, incluso cuando todos callan.", fa: "از آن روز، بعضی‌ها یاد گرفتند که گفتن حقیقت شجاعت می‌خواهد، حتی وقتی همه سکوت می‌کنند." },
  ] },
];

const builtInAudio: Record<string, { url: string; timings: { start: number; end: number }[] }> = {
  "story-a1": { url: "/_cdn/static/lingua-quest-story-a1.wav", timings: [
    { start: 0, end: 1.4 }, { start: 2.1, end: 3.8 }, { start: 4.4, end: 7.3 }, { start: 8.1, end: 10.5 }, { start: 11.3, end: 14.2 },
  ] },
  "story-a2": { url: "/_cdn/static/lingua-quest-story-a2.wav", timings: [
    { start: 0, end: 2.6 }, { start: 3.5, end: 6.6 }, { start: 7.6, end: 10.7 }, { start: 11.7, end: 14.4 }, { start: 15.4, end: 18.4 }, { start: 19.2, end: 21.7 },
  ] },
  "story-b1": { url: "/_cdn/static/lingua-quest-story-b1.wav", timings: [
    { start: 0, end: 4.1 }, { start: 5.4, end: 10.3 }, { start: 11.7, end: 16.3 }, { start: 17.7, end: 21.7 }, { start: 22.9, end: 27.7 }, { start: 29.3, end: 33.7 },
  ] },
  "story-b2": { url: "/_cdn/static/lingua-quest-story-b2.wav", timings: [
    { start: 0, end: 5 }, { start: 6.3, end: 10.3 }, { start: 11.8, end: 17.7 }, { start: 19.1, end: 23.7 }, { start: 24.7, end: 30.4 }, { start: 32.1, end: 38 }, { start: 39.4, end: 45.7 },
  ] },
};

const femaleBuiltInAudio: Record<string, { url: string; timings: { start: number; end: number }[] }> = {
  "story-a1": { url: "/_cdn/static/lingua-quest-story-a1-female.wav", timings: [{ start: 0, end: 1.4 }, { start: 2.1, end: 3.8 }, { start: 4.4, end: 7.3 }, { start: 8.1, end: 10.5 }, { start: 11.3, end: 14.2 }] },
  "story-a2": { url: "/_cdn/static/lingua-quest-story-a2-female.wav", timings: [{ start: 0, end: 2.6 }, { start: 3.5, end: 6.6 }, { start: 7.6, end: 10.7 }, { start: 11.7, end: 14.4 }, { start: 15.4, end: 18.4 }, { start: 19.2, end: 21.7 }] },
  "story-b1": { url: "/_cdn/static/lingua-quest-story-b1-female.wav", timings: [{ start: 0, end: 4.1 }, { start: 5.4, end: 10.3 }, { start: 11.7, end: 16.3 }, { start: 17.7, end: 21.7 }, { start: 22.9, end: 27.7 }, { start: 29.3, end: 33.7 }] },
  "story-b2": { url: "/_cdn/static/lingua-quest-story-b2-female.wav", timings: [{ start: 0, end: 5 }, { start: 6.3, end: 10.3 }, { start: 11.8, end: 17.7 }, { start: 19.1, end: 23.7 }, { start: 24.7, end: 30.4 }, { start: 32.1, end: 38 }, { start: 39.4, end: 45.7 }] },
};

type Props = { soundEnabled: boolean; uiLanguage?: "fa" | "en" | "es"; canTranslate?: boolean; onAddWord: (spanish: string, persian: string, example: string) => Promise<void> };

export default function StoryLibrary({ soundEnabled, uiLanguage = "fa", canTranslate = true, onAddWord }: Props) {
  const [stories, setStories] = useState<Story[]>(() => {
    try {
      const saved = typeof window !== "undefined" ? JSON.parse(localStorage.getItem("lingua-quest-stories") || "[]") : [];
      const personalStories = Array.isArray(saved)
        ? saved.filter((story: any) => story && typeof story.id === "string" && (story.id.startsWith("user-") || story.id.startsWith("pdf-")))
        : [];
      return [...personalStories, ...starterStories];
    } catch { return starterStories; }
  });
  const [selectedId, setSelectedId] = useState("story-a1");
  const [filter, setFilter] = useState<"all" | Story["level"]>("all");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [rate, setRate] = useState(0.9);
  const [narratorVoice, setNarratorVoice] = useState<"male" | "female">("male");
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [notice, setNotice] = useState("");
  const [premiumBusy, setPremiumBusy] = useState(false);
  const [premiumActive, setPremiumActive] = useState(false);
  const [audioTime, setAudioTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [adding, setAdding] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newLevel, setNewLevel] = useState<Story["level"]>("A2");
  const [newLines, setNewLines] = useState("");
  const runId = useRef(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCacheRef = useRef(new Map<string, { url: string; timings: { start: number; end: number }[] }>());

  const selectedStory = stories.find(story => story.id === selectedId) || stories[0];
  const visibleStories = useMemo(() => filter === "all" ? stories : stories.filter(story => story.level === filter), [stories, filter]);

  useEffect(() => {
    try { localStorage.setItem("lingua-quest-stories", JSON.stringify(stories.filter(story => story.id.startsWith("user-") || story.id.startsWith("pdf-")))); } catch {}
  }, [stories]);

  useEffect(() => () => {
    runId.current += 1;
    void stopLocalSpanish();
    audioRef.current?.pause();
    audioCacheRef.current.forEach(item => { if (item.url.startsWith("blob:")) URL.revokeObjectURL(item.url); });
  }, []);

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = rate;
  }, [rate]);

  const stop = () => {
    runId.current += 1;
    void stopLocalSpanish();
    audioRef.current?.pause();
    if (audioRef.current) audioRef.current.currentTime = 0;
    setPlaying(false); setPaused(false);
    setPremiumActive(false); setAudioTime(0);
  };

  const playWithDeviceVoice = (startIndex: number) => {
    if (!soundEnabled) { setNotice("صدای برنامه خاموش است؛ از نوار بالای صفحه روشنش کن."); return; }
    if (!selectedStory || typeof window === "undefined") {
      setNotice("موتور گفتار در این دستگاه در دسترس نیست."); return;
    }
    if (!selectedStory.sentences.length) return;
    const run = ++runId.current;
    void stopLocalSpanish();
    setPremiumActive(false); setCurrentIndex(startIndex); setPlaying(true); setPaused(false);
    setNotice(narratorVoice === "female" ? "صدای زنانهٔ انتخاب‌شده آماده می‌شود؛ در صورت فعال بودن PocketTTS از صدای Lola استفاده می‌شود." : "صدای اسپانیاییِ انتخاب‌شده روی دستگاه آماده می‌شود.");
    const speakNext = async (index: number) => {
      if (runId.current !== run) return;
      if (index >= selectedStory.sentences.length) { setPlaying(false); setPaused(false); return; }
      setCurrentIndex(index);
      try {
        await speakLocalSpanish(selectedStory.sentences[index].es, rate, narratorVoice);
      } catch {
        if (runId.current === run) { setPlaying(false); setPaused(false); setNotice(narratorVoice === "female" && isNaturalSpanishVoiceEnabled() ? "صدای طبیعی Lola پخش نشد؛ تنظیمات صدا را بررسی کن یا صدای دستگاه را فعال کن." : "صدای اسپانیایی در دسترس نیست؛ در تنظیمات دستگاه یک صدای es-ES فعال کن."); }
        return;
      }
      if (runId.current === run) void speakNext(index + 1);
    };
    void speakNext(startIndex);
  };

  const playFrom = async (startIndex: number) => {
    if (!soundEnabled) { setNotice("صدای برنامه خاموش است؛ از نوار بالای صفحه روشنش کن."); return; }
    if (!selectedStory || typeof window === "undefined") return;

    // When the learner opts into neural TTS, use Lola for every female
    // story line instead of mixing the saved narrator recordings with TTS.
    if (narratorVoice === "female" && isNaturalSpanishVoiceEnabled()) {
      playWithDeviceVoice(startIndex);
      return;
    }
    const cacheKey = `${selectedStory.id}:${narratorVoice}`;
    const readyAudio = narratorVoice === "female" ? femaleBuiltInAudio[selectedStory.id] : builtInAudio[selectedStory.id];
    let cached = audioCacheRef.current.get(cacheKey);
    if (!cached && readyAudio) {
      cached = readyAudio;
      audioCacheRef.current.set(cacheKey, cached);
    }
    if (!cached) {
      playWithDeviceVoice(startIndex);
      return;
    }
    stop();
    const run = runId.current;
    const audio = new Audio(cached.url);
    audioRef.current = audio;
    audio.playbackRate = rate;
    audio.onloadedmetadata = () => setAudioDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    audio.ontimeupdate = () => {
      if (runId.current !== run) return;
      setAudioTime(audio.currentTime);
      const found = cached!.timings.findIndex((timing, index) => audio.currentTime >= timing.start && (audio.currentTime < timing.end || index === cached!.timings.length - 1));
      if (found >= 0) setCurrentIndex(found);
    };
    audio.onended = () => { if (runId.current === run) { setPlaying(false); setPaused(false); setCurrentIndex(selectedStory.sentences.length - 1); } };
    audio.onerror = () => { if (runId.current === run) { setPlaying(false); setPaused(false); setNotice("پخش فایل صوتی ناموفق بود؛ دوباره تلاش کن."); } };
    audio.currentTime = cached.timings[startIndex]?.start ?? 0;
    setCurrentIndex(startIndex); setPlaying(true); setPaused(false); setPremiumActive(true);
    setNotice(`راوی ${narratorVoice === "female" ? "زن" : "مرد"} · صدای طبیعی اسپانیاییِ اسپانیا`);
    try { await audio.play(); }
    catch { setPlaying(false); setPremiumActive(false); playWithDeviceVoice(startIndex); }
  };

  const jumpTo = (index: number) => {
    if (!selectedStory) return;
    const bounded = Math.max(0, Math.min(index, selectedStory.sentences.length - 1));
    if (premiumActive && audioRef.current) {
      const timing = audioCacheRef.current.get(`${selectedStory.id}:${narratorVoice}`)?.timings[bounded];
      audioRef.current.currentTime = timing?.start ?? 0;
      setAudioTime(audioRef.current.currentTime); setCurrentIndex(bounded);
      if (!playing) void playFrom(bounded);
      return;
    }
    if (playing && !paused) playFrom(bounded);
    else { stop(); setCurrentIndex(bounded); }
  };

  const addStory = () => {
    const sentences = newLines.split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
      const split = line.split("|");
      return { es: split[0]?.trim() || "", fa: split.slice(1).join("|").trim() };
    }).filter(line => line.es && line.fa);
    if (!newTitle.trim() || sentences.length < 2) { setNotice("عنوان و دست‌کم دو جفت جملهٔ اسپانیایی و فارسی وارد کن."); return; }
    const story: Story = { id: `user-${Date.now()}`, title: newTitle.trim(), level: newLevel, summary: "داستانی که خودت اضافه کرده‌ای", sentences };
    setStories(previous => [story, ...previous]); setSelectedId(story.id); setFilter("all"); setCurrentIndex(0);
    setNewTitle(""); setNewLines(""); setAdding(false); setNotice("داستان جدید ذخیره شد.");
  };

  const addImportedStory = (data: any) => {
    const source = data.story;
    if (!source || !Array.isArray(source.sentences)) throw new Error("داستانی از فایل استخراج نشد.");
    const story: Story = { id: `pdf-${Date.now()}`, title: String(source.title || "داستان واردشده"), level: (["A1", "A2", "B1", "B2"].includes(source.level) ? source.level : "A2"), summary: String(source.summary || "استخراج‌شده از PDF"), sentences: source.sentences.filter((item: any) => item?.es && item?.fa).slice(0, 30) };
    if (story.sentences.length < 2) throw new Error("جمله‌های قابل استفاده از این PDF پیدا نشد.");
    setStories(previous => [story, ...previous]); setSelectedId(story.id); setFilter("all"); setCurrentIndex(0);
  };

  if (!selectedStory) return null;

  return (
    <section className={styles.page}>
      <div className={styles.pageHeader}>
        <div className={styles.pageTitleGroup}><img className={styles.owlMascot} src="/_cdn/static/e25fdb79-f28f-4f33-aefe-ee101dc012ca-companion-owl-transparent.png" alt="جغد دانا، راهنمای کتابخانه"/><div><span className={styles.kicker}>کتابخانهٔ شنیداری</span><h1>قصه‌هایی برای زندگی با اسپانیایی</h1><p>از A1 تا B2؛ بخوان، گوش بده و جمله‌به‌جمله پیش برو.</p></div></div>
        <div className={styles.headerBook}><BookOpen size={25}/><span>LEE · ESCUCHA · APRENDE</span></div>
      </div>
      <PdfLearningImporter mode="story" level={newLevel} onImported={addImportedStory}/>
      <div className={styles.toolbar}>
        <div className={styles.filters}>{(["all", "A1", "A2", "B1", "B2"] as const).map(level => <button key={level} onClick={() => setFilter(level)} className={filter === level ? styles.filterActive : ""}>{level === "all" ? "همه" : level}</button>)}</div>
        <Button onClick={() => setAdding(value => !value)} variant="secondary"><Plus size={16}/> داستان من</Button>
      </div>
      {adding && <div className={styles.addPanel}>
        <strong>داستان خودت را اضافه کن</strong>
        <input value={newTitle} onChange={event => setNewTitle(event.target.value)} placeholder="عنوان داستان"/>
        <select value={newLevel} onChange={event => setNewLevel(event.target.value as Story["level"])}><option>A1</option><option>A2</option><option>B1</option><option>B2</option></select>
        <textarea value={newLines} onChange={event => setNewLines(event.target.value)} rows={5} placeholder={"هر خط: جملهٔ اسپانیایی | ترجمهٔ فارسی\nLa luna está brillante. | ماه درخشان است.\nEl pueblo duerme. | روستا خوابیده است."}/>
        <div className={styles.addActions}><Button onClick={addStory}>ذخیره داستان</Button><Button variant="secondary" onClick={() => setAdding(false)}>انصراف</Button></div>
      </div>}
      <div className={styles.layout}>
        <aside className={styles.storyList}>
          <div className={styles.listHeading}>قفسهٔ داستان‌ها <span>{visibleStories.length}</span></div>
          {visibleStories.map(story => <button key={story.id} onClick={() => { stop(); setSelectedId(story.id); setCurrentIndex(0); setNotice(""); }} className={`${styles.storyCard} ${selectedStory.id === story.id ? styles.storySelected : ""}`}><span className={styles.level}>{story.level}</span><strong>{story.title}</strong><small>{story.sentences.length} جمله · اسپانیایی و فارسی</small></button>)}
          {!visibleStories.length && <p className={styles.empty}>در این سطح هنوز داستانی نیست.</p>}
        </aside>
        <article className={styles.reader}>
          <div className={styles.storyIntro}><span className={styles.level}>{selectedStory.level}</span><h2>{selectedStory.title}</h2><p>{selectedStory.summary}</p></div>
          <div className={styles.player}>
            <div className={styles.playerTop}><span><Volume2 size={15}/> خوانش طبیعی اسپانیایی</span><label>گوینده <select aria-label="انتخاب صدای راوی" value={narratorVoice} onChange={event => { stop(); setNarratorVoice(event.target.value as "male" | "female"); }}><option value="male">مرد</option><option value="female">زن</option></select></label><label>سرعت <b>{rate.toFixed(2)}×</b><input aria-label="سرعت خوانش" type="range" min="0.65" max="1.05" step="0.05" value={rate} onChange={event => setRate(Number(event.target.value))}/></label></div>
            <div className={styles.playerButtons}>
              <button onClick={() => jumpTo(currentIndex - 1)} disabled={currentIndex === 0}><SkipBack size={17}/><span>جمله قبل</span></button>
              {!playing || paused ? <button className={styles.playButton} onClick={() => { if (paused && !premiumActive) { resumeLocalSpanish(); setPaused(false); setPlaying(true); } else if (paused && premiumActive && audioRef.current) { void audioRef.current.play(); setPaused(false); setPlaying(true); } else void playFrom(currentIndex); }} disabled={!soundEnabled || premiumBusy}><Play size={18}/><span>{premiumBusy ? "آماده‌سازی" : paused ? "ادامه" : "پخش"}</span></button> : <button className={styles.playButton} onClick={() => { if (premiumActive && audioRef.current) audioRef.current.pause(); else pauseLocalSpanish(); setPaused(true); setPlaying(false); }}><Pause size={18}/><span>مکث</span></button>}
              <button onClick={stop} disabled={!playing && !paused}><Square size={16}/><span>توقف</span></button>
              <button onClick={() => jumpTo(currentIndex + 1)} disabled={currentIndex >= selectedStory.sentences.length - 1}><span>جمله بعد</span><SkipForward size={17}/></button>
            </div>
            <div className={styles.seekRow}><span>{premiumActive ? `${audioTime.toFixed(0)}s` : `${currentIndex + 1} / ${selectedStory.sentences.length}`}</span><input aria-label="جست‌وجو در فایل صوتی" type="range" min="0" max={premiumActive ? Math.max(1, audioDuration) : Math.max(0, selectedStory.sentences.length - 1)} step={premiumActive ? 0.1 : 1} value={premiumActive ? Math.min(audioTime, Math.max(1, audioDuration)) : currentIndex} onChange={event => premiumActive && audioRef.current ? (audioRef.current.currentTime = Number(event.target.value), setAudioTime(Number(event.target.value))) : jumpTo(Number(event.target.value))}/><span>{premiumActive && audioDuration ? `${audioDuration.toFixed(0)}s` : "پرش بین جمله‌ها"}</span></div>
          </div>
          <div className={styles.sentences}>
            {selectedStory.sentences.map((sentence, index) => <div key={`${selectedStory.id}-${index}`} className={`${styles.sentence} ${currentIndex === index ? styles.currentSentence : ""}`}><button type="button" className={styles.sentenceNo} onClick={() => jumpTo(index)} aria-label={`پخش جملهٔ ${index + 1}`}>{String(index + 1).padStart(2, "0")}</button><span className={styles.sentenceText}><InteractiveSpanishText text={sentence.es} className={styles.sentenceSpanish} canTranslate={canTranslate} onAddWord={onAddWord}/><small dir="rtl">{sentence.fa}</small></span></div>)}
          </div>
          {notice && <p className={styles.notice}>{notice}</p>}
          <p className={styles.deviceNote}>داستان‌های آماده فایل صوتی ذخیره‌شده دارند. داستان‌های شخصی و PDF با صدای زنانهٔ طبیعی Lola خوانده می‌شوند، اگر PocketTTS در تنظیمات فعال باشد؛ در غیر این صورت از صدای نصب‌شدهٔ دستگاه استفاده می‌شود. راوی مرد از صدای دستگاه استفاده می‌کند.</p>
        </article>
      </div>
    </section>
  );
}