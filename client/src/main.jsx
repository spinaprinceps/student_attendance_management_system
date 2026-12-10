import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import App from "./App";
import { api } from "./services/api";
import { clearAccountSession } from "./services/accountSession";
import "./styles/main.css";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 15000 } },
});
api.interceptors.response.use(undefined, (error) => {
  if (
    error.response?.status === 401 &&
    !error.config?.url?.startsWith("/auth/")
  ) {
    void clearAccountSession(queryClient);
  }
  return Promise.reject(error);
});
ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </React.StrictMode>,
);
