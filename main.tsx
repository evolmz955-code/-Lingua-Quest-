import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { GlobalContextProviders } from "./components/_globalContextProviders";
import HomePage from "./pages/_index";
import LoginPage from "./pages/login";
import "./base.css";
import { installApiFetchRouting } from "./helpers/apiBase";

function App() {
  return (
    <BrowserRouter>
      <GlobalContextProviders>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </GlobalContextProviders>
    </BrowserRouter>
  );
}

installApiFetchRouting();

const root = document.getElementById("root");
if (!root) throw new Error("Root element #root was not found");
createRoot(root).render(<React.StrictMode><App /></React.StrictMode>);
