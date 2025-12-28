// src/components/auth/AuthAction.tsx

import { useEffect, useState } from "react";
import {
  getAuth,
  verifyPasswordResetCode,
  confirmPasswordReset,
} from "firebase/auth";

export default function AuthAction() {
  const auth = getAuth();

  const [status, setStatus] = useState<
    "loading" | "ready" | "success" | "error"
  >("loading");
  const [oobCode, setOobCode] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const mode = params.get("mode");
    const code = params.get("oobCode");

    if (mode === "resetPassword" && code) {
      verifyPasswordResetCode(auth, code)
        .then(() => {
          setOobCode(code);
          setStatus("ready");
        })
        .catch(() => setStatus("error"));
    } else {
      setStatus("error");
    }
  }, [auth]);

  if (status === "loading") return <p>Checking reset link…</p>;
  if (status === "error")
    return <p>Invalid or expired password reset link.</p>;

  if (status === "success")
    return <p>Password reset successful. You can now sign in.</p>;

  return (
    <div style={{ maxWidth: 400, margin: "0 auto" }}>
      <h2>Reset your password</h2>
      <input
        type="password"
        placeholder="New password"
        value={newPassword}
        onChange={(e) => setNewPassword(e.target.value)}
        style={{ width: "100%", marginBottom: 12 }}
      />
      <button
        onClick={() => {
          confirmPasswordReset(auth, oobCode!, newPassword)
            .then(() => setStatus("success"))
            .catch(() => setStatus("error"));
        }}
      >
        Reset Password
      </button>
    </div>
  );
}
