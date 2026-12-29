import { useCallback, useEffect, useState, type ReactNode } from "react";
import { api, ApiError, isAdminKey, setAdminKey } from "./api";
import { ErrorText, Field } from "./ui";

/** Asks for the admin key when the backend refuses the dashboard. */
export default function AdminGate({ children }: { children: ReactNode }) {
  const [locked, setLocked] = useState<boolean>();
  const [key, setKey] = useState("");
  const [error, setError] = useState("");

  const check = useCallback(async (typed: boolean) => {
    try {
      await api("/admin/settings");
      setLocked(false);
    } catch (e) {
      // Other errors (backend waking up or down) are shown by the pages themselves.
      const refused = e instanceof ApiError && e.status === 403;
      setLocked(refused);
      if (refused && typed) setError("That key was not accepted.");
    }
  }, []);
  useEffect(() => {
    void check(false);
  }, [check]);

  if (locked === undefined)
    return <p className="p-8 text-center text-sm text-slate-500">Connecting… a free server can take a minute to wake up.</p>;
  if (!locked) return <>{children}</>;
  return (
    <form
      className="card mx-auto mt-24 max-w-sm space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        setError("");
        if (!isAdminKey(key.trim()))
          return setError("That is not the key: dots or other symbols were copied. Copy the key itself.");
        setAdminKey(key.trim());
        void check(true);
      }}
    >
      <h1 className="text-lg font-semibold">Dashboard login</h1>
      <Field label="Admin key">
        <input className="input" type="password" required autoComplete="current-password" value={key} onChange={(e) => setKey(e.target.value)} />
      </Field>
      <ErrorText>{error}</ErrorText>
      <button className="btn btn-primary w-full">Open dashboard</button>
    </form>
  );
}
