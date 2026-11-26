Cyclone Impact Intelligence — India Historical Dataset Pack
Generated: 2026-10-23

FILES
1. cyclone_event_history.csv
   Event-level historical index of selected notable cyclones. Includes reported deaths, selected affected-population/economic-loss values, and source URLs.
2. cyclone_state_damage.csv
   State/UT-level impact rows for events where figures were found in government reports, including deaths, houses, crop area, livestock, boats/nets, and Fani summary fields.
3. cyclone_sources.csv
   Source register with publisher, URL, and limitations.
4. 78b4b0_Best_Tracks__Data__1982-2026_.xlsx
   Bundled annual best-track workbook. Matched event tracks are exported for the map by scripts/build_cyclone_tracks.py.

IMPORTANT DATA QUALITY NOTES
- This is a researched starter dataset, not a complete census of every cyclone or every affected state from 1999 through 2026.
- Blank numeric values mean not found/verified in the sources used here; they do not mean zero.
- Some death counts differ across reports because of different reporting dates, geographic scope, and inclusion of associated floods or offshore casualties. Always use the cited source's figure and preserve the source note.
- "people_affected_million" is used only where a source reports an affected/exposed population figure. "deaths_per_million_affected" is calculated only where both values are available and should not be interpreted as a population death rate unless the denominator is defined consistently.
- Economic damage from EM-DAT/NIDM is stored as USD million in the event file. State-level economic_loss_inr_crore is left blank unless a verified INR event/state estimate was found. Do not mix nominal INR values across years without inflation adjustment.
- Official aggregate annual disaster tables often combine cyclones with floods, heavy rain, landslides, or other hazards. Do not join those totals as cyclone-specific damage.
- Before production use, verify each figure against the original report PDF, reconcile duplicate sources, add report date/page, and harmonize units.
- The 1999 Super Cyclone row's 10,000 deaths is approximate; another NIDM/EM-DAT table reports 9,843. Do not silently merge them.
- Some wind speeds and dates in the event index are included as commonly reported event values and should be validated against IMD best-track reports before model training.
- Track geometry is extracted from the bundled best-track workbook, whose source provenance is not documented in this dataset pack. Verify the workbook against official IMD cyclone reports before operational use.

SUGGESTED NEXT STEPS
1. Use cyclone_event_history.csv for historical event-level dashboard trends.
2. Use cyclone_state_damage.csv for state-wise damage bars and maps.
3. Add a unique report_id and report_page field as each official report is reviewed.
4. Add inflation-adjusted economic losses using a consistent price base year.
5. For ML, do not train on rows with missing targets; do not use synthetic data as if it were observed historical data.
