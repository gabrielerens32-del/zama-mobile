import { doc, getDoc } from "firebase/firestore";
import { useEffect, useState } from "react";

import { auth, db } from "../lib/firebase";

// Whether the signed-in user is a Zama administrator or an approved agent.
// This only decides what the screens show. The server and the security rules
// check the same thing again for every action.
export function useRoles() {
  const [state, setState] = useState({ isAdmin: false, isAgent: false, loading: true });

  useEffect(() => {
    let cancelled = false;

    const load = async (uid: string | null) => {
      if (!uid) {
        if (!cancelled) setState({ isAdmin: false, isAgent: false, loading: false });
        return;
      }
      try {
        const [userSnap, agentSnap] = await Promise.all([
          getDoc(doc(db, "users", uid)),
          getDoc(doc(db, "agents", uid)).catch(() => null),
        ]);
        if (!cancelled) {
          setState({
            isAdmin: userSnap.exists() && userSnap.data().isAdmin === true,
            isAgent: !!agentSnap && agentSnap.exists() && agentSnap.data().status === "active",
            loading: false,
          });
        }
      } catch {
        if (!cancelled) setState({ isAdmin: false, isAgent: false, loading: false });
      }
    };

    const unsubscribe = auth.onAuthStateChanged((user) => load(user?.uid ?? null));
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  return state;
}
