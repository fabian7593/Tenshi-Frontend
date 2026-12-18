import type { Reply } from "./platform";

/**
 * The notices a person chooses to receive, in the mock backend (3.2.1): `GET` and `PUT /me/notices`. Security cannot be
 * turned off, and the payments always stay in the bell. Each person keeps their own choices. Test-only.
 */

interface Choice {
  on: boolean;
  fixed: boolean;
}
interface Topic {
  key: string;
  name: string;
  description: string;
  email: Choice | null;
  in_app: Choice | null;
}

const free = (): Choice => ({ on: true, fixed: false });
const always = (): Choice => ({ on: true, fixed: true });

const topics = (): Topic[] => [
  {
    key: "security",
    name: "Security",
    description: "Your password, your email and the second step of your sign-in.",
    email: always(),
    in_app: null,
  },
  {
    key: "payments",
    name: "Payments",
    description: "A charge that failed, a refund, and a bank transfer approved or rejected.",
    email: free(),
    in_app: always(),
  },
  {
    key: "shared",
    name: "Shared with you",
    description: "When somebody shares a conversation of the AI with you.",
    email: free(),
    in_app: free(),
  },
  {
    key: "messages",
    name: "Messages",
    description: "News and other messages from this app.",
    email: free(),
    in_app: free(),
  },
];

const answer = (status: number, data: unknown): Reply => ({
  status,
  body: {
    status: { id: status === 200 ? 1 : status, message: "Success", http_code: status },
    data,
    info: status === 200 ? "Success" : "INTERNAL-ONLY notices",
  },
});

export function createNoticeChoicesMock() {
  let people = new Map<string, Topic[]>();
  const of = (email: string): Topic[] => {
    const mine = people.get(email) ?? topics();
    people.set(email, mine);
    return mine;
  };
  return {
    reset(): void {
      people = new Map();
    },
    route(method: string, path: string, body: unknown, email: string): Reply | null {
      if (path !== "/me/notices") return null;
      const mine = of(email);
      if (method === "GET") return answer(200, { topics: mine });
      const changes = (
        body as { topics?: Record<string, Partial<Record<"email" | "in_app", boolean>>> }
      ).topics;
      for (const [key, change] of Object.entries(changes ?? {})) {
        const topic = mine.find((item) => item.key === key);
        if (topic === undefined) return answer(400, null);
        for (const channel of ["email", "in_app"] as const) {
          const on = change[channel];
          if (on === undefined) continue;
          const choice = topic[channel];
          if (choice === null || (choice.fixed && !on)) return answer(400, null);
          choice.on = on;
        }
      }
      return answer(200, { topics: mine });
    },
  };
}
