# BenefitScope — Progress PPT content

**Use this file as the script for PowerPoint.**  
Each `## Slide N` is **one slide**. Keep the **titles, order, and footer** exactly as the attached *Progress PPT* template. Do **not** add slides, drop slides, or rename the headings.

**Footer on every slide (do not change):**  
`International Institute of Information Technology, Naya Raipur`  page number

**Figures:** keep `report/figures/` next to this file. Insert the PNG named under **Image**. The block diagram, sequence, and flowchart are already PNGs. Do not leave source code on a slide.

**Fill in on Slide 1:** Date, supervisor name, group member names and roll numbers.

---

## Slide 1 — Title

**Layout:** Institute header (unchanged). Title of the work. Supervisor. Date. Group members.

**Institute (template, do not rewrite):**  
Dr. Shyama Prasad Mukherjee International Institute of Information Technology, Naya Raipur

**Minor project / UG research work title**

BenefitScope: A Retrieval-Grounded System for Credit-Card Benefit Eligibility and Card Comparison

**Supervisor name:** _________________  **Date:** _________________

**Group member name:**

- _________________ (Roll No. ________)
- _________________ (Roll No. ________)

**Small line under the title (optional subtitle, not a new heading):**  
Purchase protection · Return protection · Trip-delay insurance  
Chase Sapphire Preferred · American Express Platinum · Citi Strata Premier · Capital One Venture X

**Image:** none (institute logo if the template already has one)

**Speaker:** We check the card’s own written guide. We do not approve a real claim and we do not see a live card swipe.

---

## Slide 2 — Content

**Title:** Content

Keep this list **exactly** (it is the template’s table of contents):

- Introduction
- Motivation: Issues and Challenges
- Literature Review
- Problem definition
- Objectives
- Proposed Framework / Model / System / Methodology
  - Explain with a block diagram and others
- Experimental results and discussion
- Plan of action for the project
- Conclusion and Future Directions

**Image:** none

---

## Slide 3 — Introduction

**Title:** Introduction

- Card benefit guides are long; windows, caps, and delay hours **differ by issuer**.
- A holder often does not know if **theft**, a **refused return**, or a **delayed flight** is covered.
- BenefitScope does four jobs:
  1. Stores the **numeric rules** (days, hours, dollar caps, required documents).
  2. Searches **13 downloaded guide PDFs** with TF-IDF and **quotes the page**.
  3. Decides **eligible / not eligible**; the model **may not invent a dollar limit**.
  4. **Ranks the cards already on the account** for a purchase that has not been made yet.
- A person **signs in**, turns cards on or off, and keeps a **purchase log** (date, card, item, store, days of cover left).
- On the phone, a planned purchase can be **typed**, **photographed**, chosen from a **screenshot**, or **spoken**.
- Desktop (Streamlit) and phone (Expo Go). **Not connected to a bank.**

**Image:** `report/figures/fig_ui_compare.png`  
Caption: *Compare — type, take a photo, choose a screenshot, or speak.*

---

## Slide 4 — Motivation

**Title:** Motivation

**Issues**

- The same event is covered **differently** on different cards.
  - Chase Sapphire Preferred purchase protection: **120 days, $500 / item**
  - Amex Platinum / Citi / Capital One Venture X: **90 days, $10,000 / item** (encoded rules)
- Two failures: **miss a valid claim**, or **file a claim the card does not sell** (Citi has **no return protection**).
- A fluent chatbot will **invent a cap** if the retrieved page does not contain the number.
- A person with several cards **guesses which card to use** at the shop.

**Challenges**

- PDF headings are not always on their own line → pages stay tagged `general`.
- Exclusions often continue on the **next page**.
- No public dataset labels these four cards with **page-level citations**.

**Image:** none (keep the numbers large; they are the point of this slide)

---

## Slide 5 — Literature Review

**Title:** Literature Review

Include the **required table**. Columns **must** be: References, Technique used, Database used, Accuracy / Measures, Remarks.

| References | Technique used | Database used | Accuracy / Measures | Remarks (observations / limitation) |
| --- | --- | --- | --- | --- |
| Lewis et al., 2020 | Retrieve, then generate (RAG) | Wikipedia; open-domain QA | EM / F1 on knowledge questions | Grounds answers in passages. **Does not** decide card eligibility or enforce a cap. |
| Karpukhin et al., 2020 | Dense dual-encoder retrieval | Wikipedia passages | Passage recall | Needs labeled questions. **We do not embed pages.** |
| Robertson & Zaragoza, 2009 | BM25 sparse ranking | Standard IR collections | Ranking quality | Same idea as our **TF-IDF**. Not a benefit classifier. |
| Chen et al., 2021 (FinQA) | Numerical reasoning over text + tables | Financial reports | Execution accuracy | Wrong number = wrong answer. **Documents are not card guides.** |
| Es et al., 2023 (RAGAS) | Context precision / recall / faithfulness | RAG system outputs | Precision, recall, faithfulness | We score pages and published numbers. **No LLM-as-judge.** |
| **This work** | Rules → TF-IDF → grounded LLM; card rank | 11 rules, 13 PDFs, 400 synthetic purchases | Eligibility F1 **1.0** on 28 rows; retrieval hit **0.727** | Small sample. Perfect F1 is **not** a retrieval success. |

**On the slide:** shrink the table font; keep one line per row. Full citations stay in the report.

---

## Slide 6 — Problem Definition / Problem statement

**Title:** Problem Definition / Problem statement

What is the problem, from the research gaps?

- Given a purchase \(x =\) (issuer, card, category, amount, date, event, evidence), decide  
  \(f(x) =\) (**eligible**, benefit type, quote, **page**, missing documents).
- Hard filter \(H\) fails first: wrong card, wrong event, late date, delay too short, unpaid purchase, **benefit not offered**.
- If \(H\) fails → **not eligible, no model**.
- If \(H\) passes → model may answer **only** from retrieved pages + stored numbers.
- Also: \(g(\text{sentence}, C)\) quotes protection pages for cards \(C\) on the account.
- Also: \(r(\text{sentence}, C, A)\) **ranks** those cards for a planned amount \(A\).
- A later-purchase discount counts **only if a guide page states one**.
- We **do not train** \(f\). Labels come from the rule table. Purchases are synthetic or typed.

**Image:** none (keep the three functions \(f\), \(g\), \(r\) as the visual)

---

## Slide 7 — Research Gap

**Title:** Research Gap

Observation from the review — **1–3 open challenges** for this problem:

1. **No shared task.** Open-domain QA and FinQA do not ask whether **this card** covers a theft on **day 121** or a delay of **five hours**.
2. **Numbers must be grounded, and absence is an answer.** A wrong cap is worse than a refusal. If a product has **no return protection**, the system must say so — not retrieve a nearby paragraph.
3. **The person and the next purchase are missing.** Literature systems do not store who holds which card, or rank the wallet for a television / flight **without inventing an offer**.

---

## Slide 8 — Objective(s) of the Project

**Title:** Objective(s) of the Project

Write the objectives from the problem definition, **in bullet form**:

- Encode **eleven benefits** on **four cards**, including the explicit **absence** of Citi return protection.
- Build a **TF-IDF index** over **13 issuer PDFs** that returns **title, page, and quote**.
- Decide eligibility with a **hard filter first**; call a language model **only** when a benefit is still possible.
- **Rank** the cards on one account for a planned purchase (window, cap, trip delay; offer only if stated).
- Provide a **signed-in** desktop and phone app: cards on or off, a **purchase log**, and a description that can be typed, photographed, or spoken.
- Measure **eligibility F1** and **retrieval** (hit rate, context precision, context recall).

---

## Slide 9 — Proposed Framework / Methodology

**Title:** Proposed Framework / Methodology

- Create a **block diagram**.
- Explain the working in **steps**.
- Show **pseudocode** (short).

**Image:** `report/figures/fig_block_diagram.png`  
Caption: *One account, one rule file, one set of guide PDFs.*

**Second image if the slide has room:** `report/figures/fig_flowchart.png`  
Caption: *A failed window, category, delay, or payment check never calls the model.*

**Working steps (keep to five bullets on the slide):**

1. Download guides → page chunks; tag a benefit only when the **heading is its own line**.
2. Same rule functions **label** the 400 purchases and **filter** live claims.
3. \(H\) checks card, event, category, window / hours, payment.
4. Search TF-IDF; for a claim, **keep the next page**.
5. Model at temperature 0, JSON; missing required documents force **no**.

**Pseudocode (one box, small type):**

```text
DECIDE(x):
  if no event or benefit not offered or H fails: return no (no model)
  pages ← search + neighbor page
  reply ← MODEL(x, rule, pages)
  if required documents missing: reply.eligible ← no
  return reply with quote and page
```

---

## Slide 10 — Database description

**Title:** Database description

Write the used data **in tabular form with instances**.

| Dataset name | Total classes / types | No. of instances (train / test) | Other remarks |
| --- | --- | --- | --- |
| Benefit rules (`benefits_data.json`) | 3 benefit types on 4 cards (**11** records) | 11 rules (no train/test split) | Includes **Citi: no return protection** |
| Policy guides (`sources.json` → PDFs) | Purchase / return / trip-delay pages | **13** PDFs → `data/chunks.json` | Citi file is a **third-party copy** (flagged) |
| Synthetic purchases (`data/transactions.json`) | Eligible / not eligible; 3 events + none | **400** labeled rows | Labels **computed from the rules**, not by a rater |
| Eligibility sample | Same classes | **28** (12 eligible, 16 not); **no training set** | Stratified; 14 rows reached the model |
| Account history | Per-user purchases | Starter rows + user-entered rows | Phone log shows item, store, amount, and days of cover left |

**Instances (say out loud, one line):**  
Example: Chase, electronics, $200, day 120, theft → purchase protection **possible**. Day **121** → **hard no**.

---

## Slide 11 — Experimental Results and Discussion

**Title:** Experimental Results and Discussion

The template asks for: performance analysis · model setting · benchmark · evaluation measures · accuracy graphs · confusion matrix.

**Model setting / protocol**

- Retriever: **TF-IDF + cosine** (no embeddings, no FAISS)
- Reader: Groq `openai/gpt-oss-20b`, **temperature 0**, JSON
- Nothing is **trained** → **no training / validation accuracy curve**

**Evaluation measures**

- Eligibility: accuracy, precision, recall, **F1**
- Retrieval: **hit rate**, context precision, context recall of published numbers

**Performance**

| Slice | F1 |
| --- | ---: |
| All 28 purchases | **1.0** |
| Model actually asked (14) | **1.0** |
| Each benefit type (8 rows) | **1.0** |

| Retrieval setup | Hit rate | Context precision | Context recall |
| --- | ---: | ---: | ---: |
| Benefit-type filter only | 0.727 | 1.000 | 0.591 |
| Filter + neighboring page | 1.000 | 0.727 | 0.636 |

Decision source: **model 14 · hard check 13 · rule fallback 1**

**Images (put two on this slide, rest on a backup if the panel asks):**

1. `report/figures/fig_eligibility_f1.png` — F1 by slice  
2. `report/figures/fig_retrieval.png` — retrieval scores  
3. `report/figures/fig_confusion.png` — confusion matrix (12 / 0 / 0 / 16)  
4. `report/figures/fig_decision_source.png` — who decided  
5. `report/figures/fig_compare_rank.png` — which card ranks first  

**Discussion (two bullets only):**

- Perfect F1 is **expected on hard checks** (filter = label code). The fairer test is the **14 model rows**.
- Retrieval is the gap: three benefits had **no tagged page**; neighbor search **hurts precision**.

---

## Slide 12 — Conclusion and Future Directions

**Title:** Conclusion and Future Directions

**Conclusion**

- Hard rules first; the model is called **only** when a benefit is still possible.
- On **28** labeled purchases, eligibility matched the rule **every time**.
- Retrieval of the published numbers did **not**: context recall ≈ **0.6**.
- Card rank uses windows and caps; it **does not invent** a later-purchase discount.
- Prototype for a signed-in person. **Not a bank connection.**

**Future directions**

- Dense index, **same** chunk and citation contract.
- Re-score retrieval on the full **13-PDF** corpus.
- Human rater on a **larger** claim sample.
- Official **Citi** guide; one account store for desktop and phone.

**Image:** `report/figures/fig_ui_purchase_list.png`  
Caption: *Log — saved purchases and the purchase-protection days still left.*

---

## Slide 13 — Plan of action for the remaining project work

**Title:** Plan of action for the remaining project work

| Phase | Work | Status |
| --- | --- | --- |
| 1 | Encode 11 rules; ingest 13 PDFs; TF-IDF retriever | **Done** |
| 2 | Hard filter + grounded LLM; 28-row eligibility sample | **Done** |
| 3 | Signup / login; per-account purchase list (desktop) | **Done** |
| 4 | Card ranker; phone app; photo, screenshot, and speech on Compare; purchase log | **Done** |
| 5 | Dense retrieval; re-score on frozen 13-PDF index | Remaining |
| 6 | Human-labeled claim sample; citation quality | Remaining |
| 7 | Official Citi PDF; shared accounts (desktop + phone) | Remaining |

**On the slide:** a simple Gantt / three columns — Done (green) / Remaining (open). Do not add extra headings.

---

## Slide 14 — Thank You

**Title:** Thank You

**Layout:** same closing slide as the template. Do not change the institute block.

Dr. Shyama Prasad Mukherjee International Institute of Information Technology, Naya Raipur

**Optional one line under Thank You (not a new section):**  
Questions?

---

## Appendix for the presenter (not slides — do not paste into the deck)

**If asked “why F1 = 1.0?”**  
13 of 28 never reached the model. Labels and the filter share one implementation. Quote the **14 model-asked** rows.

**If asked “is this RAGAS?”**  
We use the **names** context precision / recall. We check labeled pages and published numbers. We do **not** call an LLM judge.

**If asked “which card for a TV?”**  
$200 → Chase Sapphire Preferred (120 days). $2,000 → Capital One Venture X (higher cap). Image: `fig_compare_rank.png`.

**If asked “phone vs desktop?”**  
Same rules. Phone accounts stay on the phone. A planned purchase can be typed, photographed, chosen from a screenshot, or spoken. Desktop accounts stay in `data/users.json`.

**If asked “what do the new screens do?”**  
Compare: `fig_ui_compare.png`. Cards in play: `fig_ui_cards.png`. Log: `fig_ui_purchase_list.png`. Log in: `fig_ui_login.png`.

**Citations (if a reference slide is demanded later — it is *not* in the 14-slide template, so do not insert it unless the panel asks):**  
[1] Lewis et al., NeurIPS 2020 [2] Karpukhin et al., EMNLP 2020 [3] Robertson & Zaragoza, 2009 [4] Chen et al., FinQA, EMNLP 2021 [5] Es et al., RAGAS, 2023
