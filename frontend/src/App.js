import React, { useEffect, useState } from "react";
import Dashboard from "./components/Dashboard";

function App() {
  const [identity, setIdentity] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    async function fetchIdentity() {
      try {
        const response = await fetch("/api/auth/identity", {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        setIdentity(data);
      } catch (error) {
        if (error.name !== "AbortError") {
          setIdentity({ email: null, status: "unavailable" });
        }
      }
    }
    fetchIdentity();
    return () => controller.abort();
  }, []);

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-white shadow">
        <div className="max-w-[1920px] mx-auto flex flex-wrap items-center gap-3 px-4 py-4">
          <span className="relative h-10 w-10 flex-shrink-0">
            <img
              src="/dbt-bit-standalone.png"
              alt="dbt monitoring"
              className="h-10 w-10"
            />
            <span className="absolute -right-2 -top-2 text-lg leading-none" aria-hidden="true">
              🔍
            </span>
          </span>
          <h1 className="min-w-0 flex-1 text-2xl font-bold text-gray-900">
            Cloud Run Job Monitor
          </h1>
          <div
            className="ml-auto w-full min-w-0 text-right text-sm text-gray-500 sm:w-auto sm:max-w-[50%]"
            aria-live="polite"
            title="GCP identity used by the backend"
          >
            {identity?.email ? (
              <>
                Authenticated as{" "}
                <span className="break-all font-medium text-gray-700">
                  {identity.email}
                </span>
              </>
            ) : identity ? (
              "Authentication identity unavailable"
            ) : (
              "Checking authentication..."
            )}
          </div>
        </div>
      </header>
      <main className="max-w-[1920px] mx-auto px-4 py-6">
        <Dashboard />
      </main>
    </div>
  );
}

export default App;
