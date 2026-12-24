import { onAuthStateChanged, signInAnonymously, signOut, User } from "firebase/auth";
import { unregisterPushNotifications } from "../lib/pushNotifications";
import React, { createContext, useContext, useEffect, useState } from "react";
import { auth } from "../lib/firebase";

interface AuthContextType {
  user: User | null;
  loading: boolean;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  logout: async () => {},
});

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        if (mounted) {
          setUser(currentUser);
          setLoading(false);
        }
        return;
      }

      // Temporary guest mode: persisted Firebase anonymous auth enables
      // public marketplace reads; Firestore rules restrict guest writes.
      try {
        await signInAnonymously(auth);
      } catch (error) {
        console.error("Could not start Zama guest session:", error);
        if (mounted) {
          setUser(null);
          setLoading(false);
        }
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  const logout = async () => {
    // Must happen while still signed in, so this phone stops getting their notifications.
    await unregisterPushNotifications();
    await signOut(auth);
  };

  return (
    <AuthContext.Provider value={{ user, loading, logout }}>
      {children}
    </AuthContext.Provider>
  );
}