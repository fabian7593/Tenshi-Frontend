"use client";

import { useEffect, useRef, useState } from "react";
import type { ErrorView } from "@/lib/api-error";
import { saveShareAction, shareStateAction } from "../actions/sharing";
import {
  effective,
  sameReaders,
  withPerson,
  type ShareAudience,
  type SharePerson,
  type ShareState,
} from "../sharing-rules";

/**
 * Who reads one of my conversations, saved at every change (as Google Docs and Notion do): a window closed with the cross
 * never leaves a conversation shared by mistake. Changes made while one is being saved are saved together after it, and a
 * change that is refused goes back to what the backend has.
 */
export function useShare(conversationId: string, onChanged: (shared: boolean) => void) {
  /** What the person sees chosen (null: it is being read). */
  const [state, setState] = useState<ShareState | null>(null);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<ErrorView | null>(null);
  const kept = useRef<ShareState>({ audience: "none", people: [] });
  const wanted = useRef<ShareState | null>(null);
  const working = useRef(false);

  useEffect(() => {
    let current = true;
    void shareStateAction(conversationId).then((result) => {
      if (!current) return;
      if (result.ok === true) {
        kept.current = result.share;
        setState(result.share);
      } else setFailure(result.view);
    });
    return () => {
      current = false;
    };
  }, [conversationId]);

  /** The last thing the person chose that is not being saved yet. */
  const take = () => {
    const body = wanted.current;
    wanted.current = null;
    return body;
  };

  async function save(next: ShareState) {
    setState(next);
    setFailure(null);
    wanted.current = effective(next);
    if (working.current) return;
    working.current = true;
    setSaving(true);
    let body = take();
    while (body !== null) {
      // "Chosen people" without anybody yet is still only me: there is nothing to save
      if (sameReaders(body, kept.current)) {
        body = take();
        continue;
      }
      const result = await saveShareAction(conversationId, {
        audience: body.audience,
        userIds: body.people.map((person) => person.id),
      });
      if (result.ok === true) {
        kept.current = result.share;
        onChanged(result.share.audience !== "none");
        body = take();
      } else {
        // What was chosen after it was chosen over a list that is not the one kept
        wanted.current = null;
        setFailure(result.view);
        setState(kept.current);
        body = null;
      }
    }
    working.current = false;
    setSaving(false);
  }

  return {
    state,
    saving,
    failure,
    /** Somebody else reads it now, as it is saved: then the link is of use. */
    open: state !== null && !saving && effective(state).audience !== "none",
    choose: (audience: ShareAudience) => {
      if (state !== null && audience !== state.audience) void save({ ...state, audience });
    },
    /** A person in or out of the chosen ones. */
    pick: (person: SharePerson, chosen: boolean) => {
      if (state !== null)
        void save({ audience: "people", people: withPerson(state.people, person, chosen) });
    },
  };
}
