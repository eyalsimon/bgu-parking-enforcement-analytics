# Blue-White Parking Optimization — End-to-End Data Project (BGU Area)

From the first parking ticket to a data-driven strategy around Ben-Gurion University of the Negev (BGU). This project covers the full analytics lifecycle: anonymous mobile data collection, automated ETL pipelines, small-sample statistical modeling, permutation testing, targeted intervention deployment, and real-time KPI monitoring.

> **Disclaimer:** Insights from this project are relevant both to drivers and to municipal parking enforcement policy. It is not an attempt to bypass or evade the law—it examines a real-world pricing and enforcement system through the lens of a data analyst.

---

## 1. Background & Motivation

Paid street ("Blue-White") parking around BGU costs **₪6.80/hour** via Pango, while a single parking ticket costs **₪100**. Paying continuously adds up to hundreds of shekels per month, whereas parking blindly leads to painful fines.

This project investigates whether real-world observations and rigorous small-sample statistics can replace guesswork with an evidence-based, continuously monitored parking strategy.

---

## 2. Data Collection & Infrastructure

Field observations are collected across two primary campus parking zones:
* **Near Gate 90 (Neighborhood V)** — `סמוך לשער 90 (שכונה ו')`
* **Ben-Gurion Blvd (Soroka)** — `שדרות בן גוריון (סורוקה)`

Key components:
* **Dedicated Mobile Web Form (`Index.html`):** Anonymous entry in under a minute with no personal details required. Features quick **"Now" (`עכשיו`)** buttons for arrival/departure and browser-saved drafts so drivers can log arrival immediately and finish on departure.
* **Automated Integration (`Code.js`):** Google Apps Script receives submissions directly and streams them into Google Sheets.
* **Captured Fields:** Parking zone, date, arrival time, departure time, Pango start/end times (if activated), ticket status, and exact ticket timestamp.

---

## 3. Data Engineering & Pipeline

Every form submission automatically triggers a 4-stage pipeline that updates exposure hours and the live summary dashboard:

```mermaid
flowchart LR
    A[Mobile Web Form<br/>Index.html] -->|Submit| B[1. Deduplication<br/>Unique ID & Write Lock]
    B --> C[2. Cleaning & Validation<br/>Exclude Saturdays & Outliers]
    C --> D[3. Cost Calculation<br/>Full Pango vs. Actual Paid]
    D --> E[4. Group Separation<br/>Baseline vs. Intervention]
    E --> F[(Google Sheets<br/>Exposure Hours & KPI Summary)]
```

1. **Deduplication:** Unique record identifier paired with write locking to prevent duplicate submissions.
2. **Cleaning & Validation:** Exclusion of Saturdays and invalid/non-enforced time exceptions.
3. **Cost Calculation:** Computes theoretical continuous Pango cost (`₪6.80/hr` over enforced hours) alongside actual payments and fines.
4. **Group Separation:** Strictly isolates `Baseline` (unpaid reference observations) from the active `Intervention` group.

### Dataset Snapshot & Schema

**Current Cleaned Dataset:** **36** cleaned observation rows | **22** unpaid `Baseline` sessions (`10` at Gate 90, `12` at Ben-Gurion Blvd / Soroka) | **5** real-time recorded tickets.

| Field | Original Column | Description |
| :--- | :--- | :--- |
| `parking_area` | `אזור חנייה` | Gate 90 (Neighborhood V) or Ben-Gurion Blvd (Soroka) |
| `date` | `תאריך` | Observation date |
| `arrival_time` / `departure_time` | `שעה הגעה` / `שעה עזיבה` | Actual parking window |
| `pango_start` / `pango_end` | `שעת הפעלת פנגו` / `שעת כיבוי פנגו` | Paid parking window (`לא הופעל` if unpaid) |
| `ticket_received` | `דו"ח` | Binary fine indicator (`כן` / `לא`) |
| `ticket_time` | `שעת קבלת הדוח` | Exact timestamp when fined (`ל.ר` otherwise) |
| `fine_amount` | `קנס` | Fine charged (`₪100` or `₪0`) |
| `full_pango_cost` | `מחיר פנגו מלא` | Theoretical cost of continuous payment |
| `actual_pango_paid` | `תשלום פנגו בפועל` | Actual Pango fee paid |
| `total_cost` | `עלויות` | `actual_pango_paid + fine_amount` |
| `net_savings` | `חיסכון` | `full_pango_cost - total_cost` |

---

## 4. Statistical Methodology: Handling Small Samples

### The Problem with Naive Averages
* **Zero tickets ≠ zero risk:** Observing `0` fines in a few visits does not prove an area is safe.
* **Sparse resolution:** Splitting observations into overly narrow time windows fragments the sample.
* **Economic exposure:** Acting impulsively on noisy rates leads to unnecessary `₪100` fines.

### Proposed Solution: 1.5-Hour Blocks + 95% Wilson CI
The enforced day is segmented into **90-minute (1.5-hour) blocks** (with `18:30–19:00` as a partial closing block), analyzed **separately per location** to prevent aggregation bias.

For a standard 1.5-hour block:

```text
Block Cost = ₪6.80 × 1.5 = ₪10.20  →  Break-Even Probability = 10.20 / 100 = 10.2%
```

Each location × block cell is evaluated using a **95% Wilson Score Confidence Interval** (`z = 1.96`), which provides reliable risk bounds even with `0` observed tickets:

```text
p̂_low/high = [ p̂ + z²/(2n) ± z · √( p̂(1 - p̂)/n + z²/(4n²) ) ] / ( 1 + z²/n )
```

---

## 5. Location-Segmented EDA & Anomaly Detection

Separating parking zones isolated a localized enforcement hotspot that pooled averages would blur.

### Near Gate 90 — Neighborhood V (`n = 10` baseline sessions)

| Time Block | Sessions (`n`) | Tickets (`x`) | Observed Rate | Wilson Lower (95%) | Wilson Upper (95%) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| 08:00–09:30 | 3 | 0 | 0.0% | 0.0% | 56.1% |
| 09:30–11:00 | 6 | 0 | 0.0% | 0.0% | 39.0% |
| **11:00–12:30** | **8** | **4** | **50.0%** | **21.5%** | **78.5%** |
| 12:30–14:00 | 3 | 0 | 0.0% | 0.0% | 56.1% |
| 14:00–15:30 | 3 | 0 | 0.0% | 0.0% | 56.1% |
| 15:30–17:00 | 2 | 0 | 0.0% | 0.0% | 65.8% |
| 17:00–18:30 | 0 | 0 | — | — | — |
| 18:30–19:00 | 0 | 0 | — | — | — |

### Ben-Gurion Blvd — Soroka (`n = 12` baseline sessions)

| Time Block | Sessions (`n`) | Tickets (`x`) | Observed Rate | Wilson Lower (95%) | Wilson Upper (95%) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| 08:00–09:30 | 3 | 1 | 33.3% | 6.1% | 79.2% |
| 09:30–11:00 | 3 | 0 | 0.0% | 0.0% | 56.1% |
| 11:00–12:30 | 4 | 0 | 0.0% | 0.0% | 49.0% |
| 12:30–14:00 | 7 | 0 | 0.0% | 0.0% | 35.4% |
| 14:00–15:30 | 8 | 0 | 0.0% | 0.0% | 32.4% |
| 15:30–17:00 | 10 | 0 | 0.0% | 0.0% | 27.8% |
| 17:00–18:30 | 7 | 0 | 0.0% | 0.0% | 35.4% |
| 18:30–19:00 | 5 | 0 | 0.0% | 0.0% | 43.4% |

**Key Anomaly:** In **`11:00–12:30` near Gate 90**, **4 out of 8** sessions received a ticket (`50.0%`), driving the **Wilson lower bound to `21.5%` — more than 2× the `10.2%` break-even threshold**. During the exact same window on Ben-Gurion Blvd (Soroka), `0/4` tickets were recorded (the sole Soroka ticket occurred at `08:51` on `03/02/2026`).

---

## 6. Permutation Test: Is the Cluster Random?

To test whether the Gate 90 ticket cluster (`11:24`, `11:53`, `12:00`, `12:03`) could arise by chance, a **2,000,000-iteration permutation test** was executed:

* **Null Hypothesis ($H_0$):** Ticket risk is constant throughout each parking session.
* **Method:** Randomly reshuffle each ticket's timestamp within its actual observed parking window (`2,000,000` times).
* **Multiple-Testing Correction:** Uses the **"maximum tickets in any block"** statistic across all blocks—accounting for testing multiple time blocks rather than only the one that stood out.

| Metric | Probability ($p$) | Interpretation |
| :--- | :---: | :--- |
| All **4** Gate 90 tickets fall in the same **90-min block** | **1.1%** | Unlikely under uniform risk across the day |
| All **4** tickets fall within **≤ 39 minutes** (`11:24–12:03`) | **0.4%** | Sharp temporal clustering |

> **Caveat:** Based on **4 tickets across 4 different days**. Some could still come from the same inspector or patrol route—this is **evidence supporting a hypothesis, not conclusive proof**.

---

## 7. Strategy & Decision Rule

**Decision Rule:** Activate Pango in a time block **only if the Wilson 95% lower bound exceeds `10.2%`** (`₪10.20` block cost ÷ `₪100` fine)—meaning even under an optimistic scenario, expected fines outweigh paying for parking.

| Zone | Time Window | Active Strategy | Rationale |
| :--- | :--- | :--- | :--- |
| **Gate 90 (Neighborhood V)** | **11:00–12:30** | **Always Pay Pango** | Only block with Wilson lower bound (`21.5%`) > `10.2%` |
| **Gate 90 (Neighborhood V)** | All other hours | Unpaid (monitored) | Below decision threshold; continuously tracked |
| **Ben-Gurion Blvd (Soroka)** | All blocks | Unpaid (monitored) | No block crosses break-even threshold (`0/4` at `11:00–12:30`) |

---

## 8. Real-Time KPI Dashboard & Early Intervention Results

Automated traffic-light flags monitor both **performance** and **sample reliability**. Thresholds are mathematically synchronized across Efficiency, ROI (`ROI = E / (1 - E)`), and effective hourly cost (`₪6.80 × (1 - E)`).

### Performance KPIs

| Metric | Meaning | Current Value | Green | Yellow | Red |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Intervention Efficiency** | % savings vs. full Pango | **74.37%** | ≥ 55% | 40%–55% | < 40% |
| **Successful Intervention Rate** | % sessions with zero tickets | **100.00%** | ≥ 90% | 85%–90% | < 85% |
| **ROI** | Net savings / actual cost (synced to Efficiency) | **290.23%** | ≥ 122% | 67%–122% | < 67% |
| **Avg Parking Cost / Hour** | Effective rate vs. `₪6.80/hr` | **₪1.74** | < ₪3.06 | ₪3.06–₪4.08 | > ₪4.08 |

### Sample Health & Early Financial Impact

| Metric | Current Value | Status / Thresholds |
| :--- | :---: | :--- |
| **Sample Size (Intervention)** | **9** | **Red Flag** (`< 15` minimum; Yellow: `15–29`, Green: `≥ 30`) |
| **Total Unpaid Car-Hours** | **24.8 hrs** | Exposure volume without Pango |
| **Total Net Savings** | **₪168.41** | **Green** (`≥ ₪0`; Red: `< ₪0`) |

### Preliminary Trend — Not Yet Conclusive Proof
* **9 / 9 ticket-free sessions (`100%`)** correspond to a **95% Wilson CI of `70.1%–100%`**.
* **Rule of Three (95%):** Observing **`0` tickets across `24.8` unpaid exposure hours** yields an upper-bound rate of approximately **`0.12` tickets/hour** (`3 ÷ 24.8`). Because the economic break-even rate is **`0.068` tickets/hour** (`₪6.80 ÷ ₪100`), **we cannot yet rule out that the true risk exceeds break-even**.
* With `n = 9` (below the `15`-session threshold), both **ROI (`290%`)** and **net savings (`₪168.41`)** remain highly sensitive to a single parking session or ticket.

---

## 9. Limitations & Biases

| Risk / Bias | Description | Mitigation |
| :--- | :--- | :--- |
| **Reporting Bias** | Tendency to log an observation mainly when something unusual happens (e.g., a ticket). | Log every stay via the "Now" arrival button + saved draft; reconcile logged count against actual parking days. |
| **Inspector & Patrol Dependence** | Tickets may originate from the same inspector on the same routine route. | Record date and time and check spread across days (currently the 4 Gate 90 tickets fall on 4 different days). |
| **Enforcement Behavior Drift** | Patrol schedules, tactics, or routes can adapt to known parking patterns over time. | Re-evaluate blocks periodically and monitor KPI degradation over time. |
| **Convenience Sampling & Observer Bias** | Parking during convenient days/hours after already forming the hypothesis. | Expand across more days, hours, and participants; pre-define parking times and locations. |
| **Double-Counting & Small `n`** | A single parking session overlaps multiple blocks, while each cell holds few observations. | Report `n` and confidence intervals alongside every rate; aggregate blocks when samples are thin. |

---

## 10. Conclusion & Next Steps

A parking strategy is a **living system, not a one-time decision**:
1. **Expand the Sample:** Grow from **`9`** to **`30+`** intervention observations.
2. **Detect Enforcement Shifts:** Rely on automated KPI traffic-light flags as early-warning alerts.
3. **Continuous Calibration:** Periodically update block decisions as new field data arrives.

---

## 11. Repository Structure

```text
bgu-parking-enforcement-analytics/
├── README.md
├── data/
│   └── parking_observations.csv          # Anonymized parking & enforcement dataset
├── scripts/
│   ├── Code.js                           # Google Apps Script backend & data pipeline
│   └── Index.html                        # Anonymous mobile-friendly observation form
```

### Privacy & Reproducibility
All published observations are anonymized, and environment-specific identifiers (`SPREADSHEET_ID`, `WEB_APP_URL`) should be replaced with placeholders in public code. To reproduce locally, deploy `scripts/Code.js` and `scripts/Index.html` inside a Google Apps Script project bound to a copy of the Google Sheets schema above.
