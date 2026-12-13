# BenefitScope — Progress Presentation

**Footer on every slide:** International Institute of Information Technology, Naya Raipur  page number

Fill the supervisor, date, and names on slide 1. Each heading below is one slide. Do not add, drop, or rename slides.

---

## Slide 1 — Title

Dr. Shyama Prasad Mukherjee International Institute of Information Technology, Naya Raipur

**Minor project / UG research work title**

BenefitScope: A Retrieval-Grounded System for Credit-Card Benefit Eligibility and Card Comparison

Purchase protection · Return protection · Trip-delay insurance  
Chase Sapphire Preferred · American Express Platinum · Citi Strata Premier · Capital One Venture X

**Supervisor name:** _________________  **Date:** _________________

**Group member name:**

- _________________ (Roll No. ________)
- _________________ (Roll No. ________)

---

## Slide 2 — Content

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

---

## Slide 3 — Introduction

- Windows, caps, and delay hours differ by issuer.
- A holder often does not know if theft, a refused return, or a delayed flight is covered.
- BenefitScope stores the numeric rules, searches 13 guide PDFs with TF-IDF and quotes the page, decides eligible or not without inventing a dollar limit, and ranks the cards already on the account.
- Sign-in, cards on or off, and a purchase log. A planned purchase can be typed, photographed, chosen from a screenshot, or spoken.
- Desktop and phone. Not connected to a bank.

![Compare screen: type a description, take a photo, choose a screenshot, or speak](report/figures/fig_ui_compare.png)

*Compare — type, take a photo, choose a screenshot, or speak.*

---

## Slide 4 — Motivation

**Issues**

- Chase Sapphire Preferred purchase protection: 120 days, $500 per item. American Express Platinum, Citi Strata Premier, and Capital One Venture X: 90 days, $10,000 per item.
- Two failures: miss a valid claim, or file a claim the card does not sell. Citi has no return protection.
- A chatbot will invent a cap if the page does not contain the number.
- Several cards means a guess at the shop.

**Challenges**

- Headings are not always on their own line, so pages stay untagged.
- Exclusions often continue on the next page.
- There is no public labeled set for these four cards.

---

## Slide 5 — Literature Review

| References | Technique used | Database used | Accuracy / Measures | Remarks (observations / limitation) |
| --- | --- | --- | --- | --- |
| Lewis et al., 2020 | Retrieve, then generate | Wikipedia; open-domain QA | Exact match / F1 | Grounds answers in passages. Does not decide card eligibility or enforce a cap. |
| Karpukhin et al., 2020 | Dense retrieval | Wikipedia passages | Passage recall | Needs labeled questions. This project does not embed pages. |
| Robertson and Zaragoza, 2009 | BM25 sparse ranking | Standard IR collections | Ranking quality | Same idea as TF-IDF. Not a benefit classifier. |
| Chen et al., 2021 (FinQA) | Numerical reasoning over text and tables | Financial reports | Execution accuracy | A wrong number is a wrong answer. The documents are not card guides. |
| Es et al., 2023 (RAGAS) | Context precision, recall, faithfulness | RAG system outputs | Precision, recall, faithfulness | Pages and published numbers are scored here. No language model is used as judge. |
| This work | Rules, then TF-IDF, then a grounded model; card rank | 11 rules, 13 PDFs, 400 synthetic purchases | Eligibility F1 1.0 on 28 rows; retrieval hit rate 0.727 | Small sample. Perfect F1 is not a retrieval success. |

---

## Slide 6 — Problem Definition / Problem statement

Given a purchase, return eligible or not, the benefit, a quote, a page, and any missing documents.

- A hard filter runs first. If the card, event, date, delay, payment, or offered benefit fails, the answer is not eligible and the model is not called.
- A shopping sentence returns quoted pages for the cards on the account.
- A comparison ranks those cards for a planned amount.
- A later-purchase discount counts only if a guide page states one.
- Nothing is trained. Labels come from the rule table. Purchases are synthetic or typed by the user.

---

## Slide 7 — Research Gap

1. No shared task asks whether this card covers a theft on day 121 or a five-hour delay.
2. A wrong cap is worse than a refusal, and a missing benefit must be stated as missing.
3. Prior systems do not store who holds which card, or rank the wallet for a television or a flight without inventing an offer.

---

## Slide 8 — Objective(s) of the Project

- Encode eleven benefits on four cards, including the absence of Citi return protection.
- Index 13 issuer PDFs and return the title, the page, and a quote.
- Run a hard filter first, and call the model only when a benefit is still possible.
- Rank the cards on one account for a planned purchase.
- Provide a signed-in desktop and phone app: cards on or off, a purchase log, and a description that can be typed, photographed, or spoken.
- Measure eligibility F1, and retrieval hit rate, context precision, and context recall.

---

## Slide 9 — Proposed Framework / Methodology

![BenefitScope block diagram](report/figures/fig_block_diagram.png)

*One account, one rule file, one set of guide PDFs.*

![Claim decision flowchart](report/figures/fig_flowchart.png)

*A failed window, category, delay, or payment check never calls the model.*

**Steps**

1. Download the guides and tag a benefit only when the heading is its own line.
2. The same rules label the 400 purchases and filter live claims.
3. The filter checks card, event, category, window or hours, and payment.
4. Search with TF-IDF and keep the next page.
5. The model replies as JSON at temperature 0. Missing required documents force no.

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

| Dataset name | Total classes / types | No. of instances (train / test) | Other remarks |
| --- | --- | --- | --- |
| Benefit rules | 3 benefit types on 4 cards | 11 records. No train/test split. | Citi has no return protection. |
| Policy guides | Purchase, return, and trip-delay pages | 13 PDFs | The Citi file is a third-party copy, flagged in the source list. |
| Synthetic purchases | Eligible / not eligible | 400 labeled rows | Labels are computed from the rules, not by a rater. |
| Eligibility sample | Same classes | 28 rows. No training set. | 12 eligible, 16 not eligible. 14 rows reached the model. |
| Account history | Per-user purchases | Starter rows plus user-entered rows | The phone log shows the item, the store, the amount, and the days of cover left. |

Example: Chase, a $200 television, day 120, theft — still possible. Day 121 — hard no.

---

## Slide 11 — Experimental Results and Discussion

**Setting.** TF-IDF and cosine similarity. Reader: `openai/gpt-oss-20b`, temperature 0, JSON. Nothing is trained, so there is no training curve and no validation curve.

**Eligibility F1**

| Slice | F1 |
| --- | ---: |
| All 28 purchases | 1.0 |
| Model actually asked (14) | 1.0 |
| Each benefit type (8 rows) | 1.0 |

**Retrieval**

| Setup | Hit rate | Context precision | Context recall |
| --- | ---: | ---: | ---: |
| Benefit-type filter only | 0.727 | 1.000 | 0.591 |
| Filter plus the neighboring page | 1.000 | 0.727 | 0.636 |

Who decided the 28 rows: model 14, hard filter 13, rule fallback 1.

![Eligibility F1 by slice](report/figures/fig_eligibility_f1.png)

![Retrieval hit rate, context precision, and context recall](report/figures/fig_retrieval.png)

![Confusion matrix on 28 purchases](report/figures/fig_confusion.png)

![Who decided each row](report/figures/fig_decision_source.png)

![Which stored card ranks first](report/figures/fig_compare_rank.png)

- Perfect F1 is expected where the filter and the labels share one implementation. The fairer test is the 14 rows the model was asked.
- Retrieval is the gap. Adding the next page raises hit rate and lowers precision.

---

## Slide 12 — Conclusion and Future Directions

**Conclusion**

- Hard rules run first. The model is called only when a benefit is still possible.
- On 28 labeled purchases, the yes-or-no matched the rule every time.
- Context recall of the published numbers stayed near 0.6.
- The ranker does not invent a later-purchase discount.
- This is a prototype for a signed-in person. It is not a bank connection.

**Future directions**

- Replace TF-IDF with a dense index, and keep the same citations.
- Re-score retrieval on the full 13-PDF corpus.
- Ask a human rater on a larger claim sample.
- Replace the third-party Citi file with an official guide, and share one account store between the desktop site and the phone.

![Saved purchases on the Log tab](report/figures/fig_ui_purchase_list.png)

*Log — saved purchases and the purchase-protection days still left.*

---

## Slide 13 — Plan of action for the remaining project work

| Phase | Work | Status |
| --- | --- | --- |
| 1 | Encode 11 rules, ingest 13 PDFs, TF-IDF retriever | Done |
| 2 | Hard filter and grounded model; 28-row eligibility sample | Done |
| 3 | Sign-in and a per-account purchase list | Done |
| 4 | Card ranker, phone app, photo, screenshot, speech, and purchase log | Done |
| 5 | Dense retrieval, and a re-score of the frozen 13-PDF index | Remaining |
| 6 | Human-labeled claim sample, and citation quality | Remaining |
| 7 | Official Citi PDF, and one account store for desktop and phone | Remaining |

---

## Slide 14 — Thank You

Dr. Shyama Prasad Mukherjee International Institute of Information Technology, Naya Raipur

Questions?
