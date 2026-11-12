import { redirect } from "next/navigation";
import Assistant from "@/components/Assistant";
import { me } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function AssistantPage() {
  const user = await me();
  if (!user.features.ai) redirect("/");
  const starters = user.features.plans
    ? [
        "How am I doing on my budget this month?",
        "I'm at 1,900 kcal today. What can I eat tonight to hit my target?",
        "My shoulder hurt on bench press today. What should I change?",
        "Explain the Lithuanian investment account simply.",
      ]
    : [
        "How am I doing on my budget this month?",
        "Help me set up a simple monthly budget.",
        "How much protein should I eat to build muscle?",
        "Explain the Lithuanian investment account simply.",
      ];
  return <Assistant starters={starters} />;
}
