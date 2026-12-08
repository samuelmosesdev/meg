import { useEffect, useState } from "react";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { getMe } from "@/lib/meg/api";
import { messageOf } from "@/lib/meg/format";
import type { Me } from "@/lib/meg/types";

let cache: { id: string; me: Me } | null = null;

export function useMe() {
  const { user, isPending } = useCurrentUserState();
  const [me, setMe] = useState<Me | null>(cache && user?.id === cache.id ? cache.me : null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user?.id) {
      cache = null;
      setMe(null);
      return;
    }
    let live = true;
    getMe()
      .then((next) => {
        cache = { id: user.id, me: next };
        if (live) setMe(next);
      })
      .catch((reason) => {
        if (live) setError(messageOf(reason));
      });
    return () => {
      live = false;
    };
  }, [user?.id]);

  async function refresh() {
    const next = await getMe();
    cache = { id: next.userId, me: next };
    setMe(next);
    return next;
  }

  return { user, isPending, me, error, refresh };
}
