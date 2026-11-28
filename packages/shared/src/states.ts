// src/states.ts — the five South Indian states the sales team covers, their districts, and where each district's
// headquarters is. Tamil Nadu is the primary state and the default everywhere.
//
// Positions are APPROXIMATE (district headquarters, to about 1 km) and exist only to place schools on the map and
// estimate distances — never for addresses. District lists follow the current administrative maps
// (TN 38, Kerala 14, Karnataka 31, Andhra Pradesh 26, Telangana 33); if a state ever creates a new district, add it here.
import { normPlace, roadKm, TN_DISTRICTS, TOWNS, type GeoLevel, type LatLng, type Located } from "./tnGeo.js";

export const SOUTH_STATES = ["Tamil Nadu", "Kerala", "Karnataka", "Andhra Pradesh", "Telangana"] as const;
export type SouthState = (typeof SOUTH_STATES)[number];
/** Tamil Nadu first: it is where most of the work is. */
export const DEFAULT_STATE: SouthState = "Tamil Nadu";

const p = (lat: number, lng: number): LatLng => ({ lat, lng });

const KERALA: Record<string, LatLng> = {
    Thiruvananthapuram: p(8.52, 76.94), Kollam: p(8.89, 76.61), Pathanamthitta: p(9.26, 76.79), Alappuzha: p(9.49, 76.34),
    Kottayam: p(9.59, 76.52), Idukki: p(9.85, 76.94), Ernakulam: p(9.98, 76.28), Thrissur: p(10.53, 76.21),
    Palakkad: p(10.78, 76.65), Malappuram: p(11.07, 76.07), Kozhikode: p(11.26, 75.78), Wayanad: p(11.61, 76.08),
    Kannur: p(11.87, 75.37), Kasaragod: p(12.5, 74.99),
};

const KARNATAKA: Record<string, LatLng> = {
    Bagalkot: p(16.18, 75.7), Ballari: p(15.14, 76.92), Belagavi: p(15.85, 74.5), "Bengaluru Rural": p(13.19, 77.71),
    "Bengaluru Urban": p(12.97, 77.59), Bidar: p(17.91, 77.52), Chamarajanagar: p(11.93, 76.94),
    Chikkaballapur: p(13.43, 77.73), Chikkamagaluru: p(13.32, 75.77), Chitradurga: p(14.23, 76.4),
    "Dakshina Kannada": p(12.87, 74.84), Davanagere: p(14.47, 75.92), Dharwad: p(15.46, 75.01), Gadag: p(15.43, 75.63),
    Hassan: p(13.0, 76.1), Haveri: p(14.79, 75.4), Kalaburagi: p(17.33, 76.83), Kodagu: p(12.42, 75.74), Kolar: p(13.14, 78.13),
    Koppal: p(15.35, 76.15), Mandya: p(12.52, 76.9), Mysuru: p(12.3, 76.64), Raichur: p(16.21, 77.36),
    Ramanagara: p(12.72, 77.28), Shivamogga: p(13.93, 75.57), Tumakuru: p(13.34, 77.1), Udupi: p(13.34, 74.74),
    "Uttara Kannada": p(14.8, 74.13), Vijayanagara: p(15.27, 76.39), Vijayapura: p(16.83, 75.71), Yadgir: p(16.77, 77.14),
};

const ANDHRA: Record<string, LatLng> = {
    "Alluri Sitharama Raju": p(18.08, 82.67), Anakapalli: p(17.69, 83.0), Ananthapuramu: p(14.68, 77.6),
    Annamayya: p(14.05, 78.75), Bapatla: p(15.9, 80.47), Chittoor: p(13.22, 79.1), Konaseema: p(16.58, 82.01),
    "East Godavari": p(17.0, 81.78), Eluru: p(16.71, 81.1), Guntur: p(16.31, 80.44), Kakinada: p(16.99, 82.25),
    Krishna: p(16.17, 81.13), Kurnool: p(15.83, 78.04), Nandyal: p(15.48, 78.48), NTR: p(16.51, 80.65),
    Palnadu: p(16.24, 80.05), "Parvathipuram Manyam": p(18.78, 83.43), Prakasam: p(15.5, 80.05), Nellore: p(14.44, 79.99),
    "Sri Sathya Sai": p(14.17, 77.81), Srikakulam: p(18.3, 83.9), Tirupati: p(13.63, 79.42),
    Visakhapatnam: p(17.69, 83.22), Vizianagaram: p(18.11, 83.4), "West Godavari": p(16.54, 81.52), "YSR Kadapa": p(14.47, 78.82),
};

const TELANGANA: Record<string, LatLng> = {
    Adilabad: p(19.67, 78.53), "Bhadradri Kothagudem": p(17.55, 80.62), Hanumakonda: p(18.0, 79.58),
    Hyderabad: p(17.39, 78.49), Jagtial: p(18.79, 78.91), Jangaon: p(17.72, 79.15),
    "Jayashankar Bhupalpally": p(18.43, 79.87), "Jogulamba Gadwal": p(16.23, 77.8), Kamareddy: p(18.32, 78.34),
    Karimnagar: p(18.44, 79.13), Khammam: p(17.25, 80.15), "Kumuram Bheem Asifabad": p(19.37, 79.28),
    Mahabubabad: p(17.6, 80.0), Mahabubnagar: p(16.74, 77.99), Mancherial: p(18.87, 79.46), Medak: p(18.05, 78.26),
    "Medchal-Malkajgiri": p(17.54, 78.57), Mulugu: p(18.19, 80.0), Nagarkurnool: p(16.48, 78.32), Nalgonda: p(17.05, 79.27),
    Narayanpet: p(16.74, 77.5), Nirmal: p(19.1, 78.34), Nizamabad: p(18.67, 78.09), Peddapalli: p(18.62, 79.38),
    "Rajanna Sircilla": p(18.39, 78.83), Rangareddy: p(17.25, 78.25), Sangareddy: p(17.62, 78.09), Siddipet: p(18.1, 78.85),
    Suryapet: p(17.14, 79.62), Vikarabad: p(17.34, 77.9), Wanaparthy: p(16.36, 78.06), Warangal: p(17.98, 79.6),
    "Yadadri Bhuvanagiri": p(17.51, 78.89),
};

/** Every state's districts with their headquarters. */
export const DISTRICTS_BY_STATE: Record<SouthState, Record<string, LatLng>> = {
    "Tamil Nadu": TN_DISTRICTS,
    Kerala: KERALA,
    Karnataka: KARNATAKA,
    "Andhra Pradesh": ANDHRA,
    Telangana: TELANGANA,
};

export const isSouthState = (s: string): s is SouthState => (SOUTH_STATES as readonly string[]).includes(s);

/** A state's district names, A–Z. */
export const districtsOf = (state: SouthState): string[] => Object.keys(DISTRICTS_BY_STATE[state]).sort((a, b) => a.localeCompare(b));

const BY_NAME = new Map<string, { name: string; state: SouthState; at: LatLng }>();
for (const state of SOUTH_STATES) {
    for (const [name, at] of Object.entries(DISTRICTS_BY_STATE[state])) BY_NAME.set(name.trim().toLowerCase(), { name, state, at });
}

/** Look a district up by name (any case) in any state. */
export const findDistrict = (name: string) => BY_NAME.get(name.trim().toLowerCase()) ?? null;

/** Which state a district is in, or null if it isn't a known district. */
export const stateOfDistrict = (name: string): SouthState | null => findDistrict(name)?.state ?? null;

/** Best known position of a school: its pin, else its town, else its district. null if nothing is known. */
export function locate(s: { lat?: number | null; lng?: number | null; place: string; district: string }): Located | null {
    if (typeof s.lat === "number" && typeof s.lng === "number") return { lat: s.lat, lng: s.lng, level: "pin" as GeoLevel };
    const town = TOWNS[normPlace(s.place)];
    if (town) return { ...town, level: "town" };
    const dist = findDistrict(s.district);
    return dist ? { ...dist.at, level: "district" } : null;
}

/** Districts closest to `from` (by their headquarters, across state borders), nearest first, within `maxKm` by road. */
export function nearbyDistricts(from: string, limit = 5, maxKm = 140): { name: string; km: number; state: SouthState }[] {
    const origin = findDistrict(from);
    if (!origin) return [];
    return [...BY_NAME.values()]
        .filter((d) => d.name !== origin.name)
        .map((d) => ({ name: d.name, state: d.state, km: roadKm(origin.at, d.at) }))
        .filter((d) => d.km <= maxKm)
        .sort((a, b) => a.km - b.km)
        .slice(0, limit);
}


