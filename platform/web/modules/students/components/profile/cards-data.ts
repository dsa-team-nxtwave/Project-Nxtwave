/*

Author : soumya ranjan sahoo
Date : 30 Nov 2026
@ Nxtwave

*/

import "server-only";
import { listInteractions } from "@nxtone/interactions-ui/data";
import { coveredLabel, isSupport, STATUS_LABEL, type Interaction } from "@nxtone/interactions-ui/lib/types";
import { roomsByInteraction } from "@nxtone/interactions-ui/room/data";
import { longDate } from "@/modules/students/components/profile/hybrid";
import type { InteractionCard } from "@/modules/students/components/profile/interaction-cards";

/**
 * A student's interactions for the Student page (staff) and My progress (the student): the raw rows
 * for the roadmap, stats and heatmap, and the cards (oldest = 1) with their code rooms. Transcripts
 * never go to the browser. For the student themself, staff-only parts are left out: the remarks and
 * who edited it.
 */
export async function studentInteractions(niatId: string, forStudent = false): Promise<{ raw: Interaction[]; cards: InteractionCard[] }> {
  const raw = await listInteractions({ niatId });
  const rooms = await roomsByInteraction(raw.map((it) => it.id));
  const cards = raw.map((it, i): InteractionCard => ({
    id: it.id,
    number: raw.length - i,
    ymd: it.date,
    dateLabel: longDate(it.date),
    covered: coveredLabel(it.topics, it.subtopics) || "—",
    statusKey: it.status,
    statusLabel: STATUS_LABEL[it.status],
    rating: it.rating,
    level: it.level,
    steps: [...new Set(Object.values(it.stepsReached).filter(Boolean))].join(", "),
    round: it.round,
    takenBy: it.takenBy,
    support: isSupport(it),
    poc: it.pocAtTime,
    remarks: forStudent ? "" : it.remarks,
    performedWell: it.performedWell,
    improvementAreas: it.improvementAreas,
    actionItems: it.actionItems,
    questions: it.questions.map((q) => ({ title: q.title, tag: q.offRoadmap ? "Off-roadmap" : (q.step ?? "") })),
    stepList: Object.entries(it.stepsReached).map(([k, v]) => [k, String(v)] as [string, string]),
    codeRoom: rooms[it.id] ?? null,
    edited: forStudent ? null : (it.edited ?? null),
  }));
  return { raw, cards };
}
