// src/lib/crm/districts.ts — how much of each state we have covered: which districts we have been to, which we still
// have to visit, and which ones the team has starred as important.
import { districtsOf, type DistrictPlanDTO, type SchoolDTO, type SouthState } from "@robago/shared";
import { isProspect } from "./meta";
import { SchoolStage } from "@robago/shared";

export interface DistrictInfo {
    name: string;
    important: boolean;
    /** Schools we have met (anything past "not approached"). */
    visited: number;
    /** Schools listed but not approached yet. */
    prospects: number;
    confirmed: number;
}

/** A district counts as "visited" as soon as we have met one school there. */
export const districtVisited = (d: DistrictInfo) => d.visited > 0;

/** EVERY district of the state — including ones with no schools listed yet — with what we know about each. */
export function districtInfos(state: SouthState, schools: SchoolDTO[], plan: DistrictPlanDTO[]): DistrictInfo[] {
    const stars = new Set(plan.filter((p) => p.state === state && p.important).map((p) => p.district));
    const by = new Map<string, DistrictInfo>(
        districtsOf(state).map((name) => [name, { name, important: stars.has(name), visited: 0, prospects: 0, confirmed: 0 }]),
    );
    for (const s of schools) {
        const d = by.get(s.district);
        if (!d) continue; // a school filed under a non-standard spelling is not counted against a real district
        if (isProspect(s)) d.prospects++;
        else d.visited++;
        if (s.stage === SchoolStage.Confirmed) d.confirmed++;
    }
    return [...by.values()];
}

export interface StateSummary {
    state: SouthState;
    /** All districts in the state. */
    districts: number;
    /** Districts starred as important. */
    important: number;
    /** Districts where we have met at least one school. */
    visited: number;
    /** Districts with no visit yet. */
    toGo: number;
    /** Important districts we have not been to yet — the first ones to plan. */
    importantToGo: number;
    importantVisited: number;
    schoolsVisited: number;
    schoolsToApproach: number;
}

export function summarizeState(state: SouthState, infos: DistrictInfo[]): StateSummary {
    const visited = infos.filter(districtVisited);
    const important = infos.filter((d) => d.important);
    return {
        state,
        districts: infos.length,
        important: important.length,
        visited: visited.length,
        toGo: infos.length - visited.length,
        importantToGo: important.filter((d) => !districtVisited(d)).length,
        importantVisited: important.filter(districtVisited).length,
        schoolsVisited: infos.reduce((s, d) => s + d.visited, 0),
        schoolsToApproach: infos.reduce((s, d) => s + d.prospects, 0),
    };
}
