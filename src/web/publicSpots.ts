import file from './publicSpots.json?raw'
import { parseExport } from './spots.js'

/**
 * Real lines that everybody sees, from festivals and records.
 * The file is an ordinary export, made as described in .claude/skills/place-lines/SKILL.md.
 *
 * City lines are left out, as the app shows urban lines only in developer mode. Leipzig-Grünau,
 * the HOEG in Bremen and the Berlin club's lines are the exceptions. Other known ones:
 * - Chemnitz, KOSMOS 2024: 630 m, up to 50 m high, high-rise at the Schloßteich to the Schloßkirche tower
 * - Chemnitz 2022: two lines, 33 m high, over the Brückenstraße at the Karl-Marx-Monument
 * - Göttingen 2026: 250 m, 60 m high, between the towers of St. Johannis and St. Jacobi
 * - Nuremberg 2020: 230 m, 73 m high, between two floodlight masts of the stadium
 * - Görlitz 2022: 30 m high, over the Neiße from the Dreiradenmühle to the Peterskirche
 * Source of all five: https://www.konnektonauten.de/projects/
 * - Bremen 2024: two lines over the Weser from the Stephanikirche, https://slacklinebremen.de/projekte/
 */
export const PUBLIC_SPOTS = parseExport(file).spots
