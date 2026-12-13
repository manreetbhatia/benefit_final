> The submission file is [Final_Project_Report.md](Final_Project_Report.md). It follows the institute format and includes the diagram, screen, and result photos. This file is the earlier draft.

# BenefitScope: A Retrieval-Grounded System for Credit-Card Benefit Eligibility and Card Comparison

**Project report submitted for**  
*Xth Semester Minor Project / UG Research Work-X*  
**in**  
Department of _________________

**By,**  
Name of the members (Roll Number)

Department of _________________  
Dr. Shyama Prasad Mukherjee International Institute of Information Technology, Naya Raipur  
(A Joint Initiative of Govt. of Chhattisgarh and NTPC)  
Email: iiitnr@iiitnr.ac.in, Tel: (0771) 2474040, Web: [www.iiitnr.ac.in](https://www.iiitnr.ac.in)

---

> **How to use this file.** Paste each section into the department Word/IEEE template. Replace names, roll numbers, department, semester, month, and year. Keep the figures in `report/figures/` next to this file, or copy them into the Word document. Confirm the abstract (under 250 words) and the impact statement (under 150 words) in Word after pasting. Do not paste this note.

---

## Certificate

This is to certify that the project titled **“BenefitScope: A Retrieval-Grounded System for Credit-Card Benefit Eligibility and Card Comparison”** by **“AUTHOR NAMES”** has been carried out under my/our supervision and that this work has not been submitted elsewhere for a degree.

(Signature of Guide)

___________________________________________  
Guide Name  
Position of Guide  
Department of _________________  
Dr. SPM IIIT-NR  
Month, Year

---

## Declaration

I declare that this written submission represents my ideas in my own words and where others' ideas or words have been included, I have adequately cited and referenced the original sources. I also declare that I have adhered to all principles of academic honesty and integrity and have not misrepresented or fabricated or falsified any idea/data/fact/source in my submission. I understand that any violation of the above will be cause for disciplinary action by the Institute and can also evoke penal action from the sources which have thus not been properly cited or from whom proper permission has not been taken when needed.

(Signature of Author)

_________________  
Author Name  
(Roll Number)  
Date : ___________________

---

## 1. Plagiarism Report

*(The plagiarism of the minor project report must be less than 10% for final acceptance of the report by panel members. Attach the official similarity report here.)*

| Item | Value |
| --- | --- |
| Tool used | _________________ |
| Similarity index | ______ % |
| Date of check | _________________ |
| File submitted | BenefitScope_project_report |

---

## 2. Approval Sheet

This project report entitled **“BenefitScope: A Retrieval-Grounded System for Credit-Card Benefit Eligibility and Card Comparison”** by **“AUTHOR NAMES”** is approved for *Xth Semester Minor Project / UG Research Work-X*.

(Signature of Examiner - I)  
________________________  
Name of Examiner - I

(Signature of Examiner - II)  
________________________  
Name of Examiner - II

(Signature of Chair)  
________________________  
Name of Chair

Date: ____________  Place: ____________

---

## Abstract

Credit-card protection rules sit in long guides, and the numbers change with the issuer. A theft inside a 120-day window on one card can sit outside a 90-day window on another, and a delayed flight can be covered only after six hours or only after twelve. BenefitScope checks purchase protection, return protection, and trip-delay insurance for four cards: Chase Sapphire Preferred, American Express Platinum, Citi Strata Premier, and Capital One Venture X. Eleven rules were taken from issuer materials. Thirteen benefit-guide PDFs were indexed with TF-IDF. Four hundred synthetic purchases were labeled from those rules, including the last covered day and a delay one hour too short. A deterministic filter rejects claims that fail the card, category, date, delay, or payment test. Only the claims that survive are sent to a language model with a short guide quote. The model must cite the page and may not invent a dollar limit. On a stratified sample of 28 purchases, eligibility precision, recall, and F1 were all 1.0. Retrieval was weaker: with a benefit-type filter, hit rate was 0.727 and context recall of the published numbers was 0.591. A signed-in desktop and phone app lists purchases, answers a shopping sentence from the PDFs, and ranks the held cards for a purchase not yet made. The current guides do not state a discount on the next purchase, and the screen says so. BenefitScope is a grounded prototype, not a live link to a bank.

*(Word count: 241.)*

---

## Impact Statement

Cardholders miss valid protection claims, and they also file claims a card does not offer. BenefitScope shows the written rule and a guide page before a claim starts. On a sample of 28 labeled purchases, the yes-or-no decision matched the rule every time. Thirteen of those decisions were hard rejections, so the model was not asked to guess. The result is a cited page, or a plain reason such as a late date, a short delay, or a missing benefit. Citi Strata Premier is reported as having no return protection, not a guessed policy. The screens also rank the cards a person already holds for a planned purchase. It is not a production claims desk: purchases are synthetic or typed by the user, search still misses some published caps, and no next-purchase discount is stated in the guides.

*(Word count: 138.)*

---

## Index Terms

benefit eligibility, card comparison, credit-card guides, large language models, purchase protection, retrieval-augmented generation, TF-IDF

---

## I. Introduction

A guide to benefits is the contract behind purchase protection, return protection, and trip-delay insurance. Holders do not read it at the moment of a loss. The figures that matter — how many days, how many hours, how many dollars — are easy to confuse across Chase, American Express, Citi, and Capital One. A chatbot that answers from memory can sound sure and still be wrong. BenefitScope keeps those figures tied to a stored rule and to a page in a downloaded guide.

The system answers three questions.

1. **Claim.** Given a purchase and an event, is this card’s benefit available, and which page says so?
2. **Shopping.** Given a sentence such as “I want to buy a Sony TV from xyz store,” which protection pages apply, and does any uploaded page state a discount on a later purchase?
3. **Comparison.** Given several cards on one account, which card is the better match for that planned purchase, using the stored windows, caps, and (only if a guide states one) a later-purchase offer?

All three questions are answered for a signed-in person. The purchase list shows the date, the card, the item, and the store. The work is a prototype. It does not connect to a bank, and it does not file a claim.

### A. Contributions

The major contributions of this work are the following.

1. **A rule layer** for eleven benefits on four cards, including an explicit absence: Citi Strata Premier has purchase protection and trip-delay insurance and does not have return protection. Labels for synthetic purchases are computed from this layer, not assigned by hand.
2. **A document layer.** Thirteen issuer PDFs are registered, downloaded, split into pages, and searched with TF-IDF. A claim or a shopping question returns the document title, page, and a quote.
3. **A decision layer.** Hard checks run first. The language model is called only when a benefit is still possible. Missing documents are computed in code. A model demand for a document the checklist does not require does not override the rule.
4. **A comparison layer.** Cards already on the account are ranked for a planned purchase using purchase protection, return protection, trip-delay insurance, and a later-purchase discount only when a guide page states one. A price above a cap is treated as partial cover, not as an automatic no.
5. **A person layer.** Signup and login, a salted password hash, and a purchase history limited to the cards selected for that account, on both the desktop site and an Expo Go phone app.
6. **A preliminary evaluation.** Retrieval hit rate, context precision, and context recall on the eleven rules, and eligibility precision, recall, and F1 on 28 labeled purchases.

The remainder of this report is organized as follows. Section II states why the problem is difficult. Section III reviews related retrieval and financial-document work and the gap those papers leave. Section IV defines the decision problem. Section V explains the system, with block, sequence, and ranking diagrams. Section VI reports the measurements, graphs, and their limits. Section VII concludes and lists future work.

---

## II. Motivation

Three protections look similar and are not.

**Purchase protection** pays after theft or damage inside a window that starts on the purchase date. On the rules used here, Chase Sapphire Preferred allows 120 days and up to $500 per item. American Express Platinum, Citi Strata Premier, and Capital One Venture X allow 90 days, with a much higher per-claim cap on the materials we encoded ($10,000).

**Return protection** pays when the store will not take an undamaged item back. Chase Sapphire Preferred and Capital One Venture X use 90 days; the per-item caps in our rule table are $500 and $300. American Express Platinum return protection does not list jewelry. Citi Strata Premier has no return-protection record at all.

**Trip-delay insurance** pays expenses after a common-carrier delay. Chase Sapphire Preferred requires 12 hours. American Express Platinum, Citi Strata Premier, and Capital One Venture X require 6 hours, with a $500 cap in the rule table. Capital One Venture X requires the full fare on the card.

Two failures follow from that table. A holder can miss a real claim, or a system can invent a claim the card does not sell. Citi is the clear case of the second failure: return protection is absent, not merely missing from our file by accident. A third failure is numeric. If the retrieved page does not contain “$500” or “twelve (12) hours,” a fluent model will often supply a number anyway.

A fourth failure appears at the shop, not after a loss. A person who holds several cards has to guess which one to use. The longer Chase window is better for a $200 television. The higher Capital One and American Express caps are better for a $2,000 television. BenefitScope ranks those cards from the same rule table so the guess is replaced by a cited comparison.

Search has its own difficulty. Benefit headings are not always on a line by themselves, so a page can stay tagged as general. Exclusions often continue on the next page. The recorded retrieval run found no page tagged as Chase Sapphire Preferred return protection, American Express Platinum trip delay, or Citi trip delay. Neighboring-page search still returns text, but some of that text is the wrong section.

The project also had to be about a person, not a shared spreadsheet. Signup, a card list, and a per-account history answer “what did this cardholder buy, on which card, and on which date?” They do not connect to a bank.

---

## III. Literature Work

BenefitScope sits next to retrieval-augmented generation, sparse search, and question answering over financial documents. It is not a new language model, and it is not a claim-payment network.

Lewis et al. introduced retrieval-augmented generation: a retriever fetches passages and a generator conditions on them instead of relying only on parameters [1]. That design is why our claim prompt includes guide text. Their experiments are open-domain questions over Wikipedia, not coverage windows or card names. Karpukhin et al. showed that a trained dense retriever can recall the passage that contains the answer [2]. We did not train a dense index. The retriever is TF-IDF, in the same sparse family as BM25, the ranking function surveyed by Robertson and Zaragoza [3]. Sparse matching is a reasonable first tool when the query contains a rare phrase such as “return protection” or “trip delay.”

Chen et al. built FinQA for numerical reasoning over financial reports [4]. That work matters because a wrong number is a wrong answer. Their documents are earnings filings and tables, not a guide to benefits, so their execution accuracy is not a score we can place next to ours. Es et al. proposed RAGAS to score context precision, context recall, and faithfulness of retrieval-augmented answers [5]. Our evaluation uses context precision and context recall in that spirit. We compute them by checking labeled benefit pages and published numbers. We do not call an LLM as the judge.

Card-comparison tools in the consumer market rank cards on annual fees, points, and advertised welcome offers. They do not score a specific planned purchase against the purchase-protection window, the return-protection cap, and a later-purchase discount that is allowed only when a guide page states one.

### A. Comparison of related work

| References | Technique used | Database used | Accuracy / measures | Remarks (observations / limitations) |
| --- | --- | --- | --- | --- |
| Lewis et al., 2020 [1] | Retrieve passages, then generate | Wikipedia; open-domain QA sets | Exact match and F1 on knowledge questions (a different task) | Shows that retrieved text reduces reliance on model memory. Does not decide card eligibility or enforce a coverage cap. |
| Karpukhin et al., 2020 [2] | Dense dual-encoder retrieval | Wikipedia passages | Passage recall at a cutoff (a different task) | Strong when many labeled questions exist. This project does not embed pages. |
| Robertson and Zaragoza, 2009 [3] | BM25 sparse ranking | Standard information-retrieval collections | Ranking quality on those collections | Same idea as our TF-IDF: overlap of words. Not a benefit classifier. |
| Chen et al., 2021 [4] | Numerical reasoning over text and tables | FinQA financial reports | Execution accuracy on finance questions (a different task) | Motivates checking every dollar figure. The documents are not card guides. |
| Es et al., 2023 [5] | Reference-based and judge-based RAG scores | RAG system outputs | Context precision, context recall, faithfulness | We report precision and recall of retrieved pages and of published numbers. We do not use their LLM judge. |
| This work | Rules, then TF-IDF, then a grounded model call; card ranking from the same rules | 11 benefit rules; 13 guide PDFs; 400 synthetic purchases | Eligibility F1 1.0 on 28 purchases; retrieval hit rate 0.727 (filter only) and 1.0 (with the next page) | Small sample. Perfect F1 is not a retrieval success. See Section VI. |

No public dataset known to us labels purchase protection, return protection, and trip delay on these four cards with page-level citations. That is why the purchases in this project are synthetic and why their labels are derived from the rule file.

### B. Gap, issues, and challenges

From the table, five gaps define this minor project.

1. **No shared task.** Open-domain QA and FinQA do not ask whether a specific card covers a theft on day 121 or a delay of five hours.
2. **Numbers must be grounded.** A fluent answer that states the wrong cap is worse than a refusal. The system needs a rule for the number and a page that can be opened.
3. **Absence is an answer.** If a product has no return protection, the correct output is that absence. Literature systems that always return a passage will still “find” a nearby paragraph.
4. **The person is missing.** Retrieval papers do not store who holds which card, or what that person bought on which date.
5. **The next purchase is missing.** Consumer card-rankers do not score a planned television or flight against the protection windows of the cards already in the wallet, and they invent offers that the uploaded guides do not state.

The practical challenges follow: PDF headings that do not fall on their own line, exclusions on the next page, a model that asks for documents the checklist does not require, a token limit that rejects long prompts, and a ranking that must not treat a price above a cap as an automatic no. None of these are solved by citing a higher score from a different dataset.

---

## IV. Problem Definition

Let a purchase be

\[
x = (\text{issuer},\; \text{card},\; \text{category},\; \text{amount},\; \text{date},\; \text{event},\; \text{evidence}).
\]

The event is theft, damage, a refused return, a flight delay with a length in hours, or none. Benefit \(b\) is purchase protection, return protection, trip delay, or none. The claim task is

\[
f(x) = (\text{eligible},\; b,\; \text{confidence},\; \text{quote},\; \text{source},\; \text{missing}),
\]

where \(\text{source}\) is a title, a page, and a URL.

A hard filter \(H(x, b)\) fails if the benefit is for another card, the event does not match \(b\), the category is outside the rule, the amount is not positive, the date is past the window, the delay is too short, or the card-payment rule is missed. A price above the cap does not fail \(H\), because part of the price can still be reimbursed. If \(H\) fails, \(f\) returns not eligible and does not call a model. If the card has no such benefit, that absence is the reason. If \(H\) passes, the model may answer only from the retrieved pages and the stored rule. Missing required documents force eligible to no.

A shopping lookup \(g(\text{sentence}, C)\) returns protection quotes and a next-purchase quote for the cards \(C\) on the account. The discount list stays empty unless the page itself states a discount, a statement credit, or a next purchase.

A comparison \(r(\text{sentence}, C, A)\) ranks the same cards for a planned purchase of amount \(A\). The score uses the purchase-protection window and cap, the return-protection window and cap, the trip-delay threshold when the sentence is a flight, filing-deadline points, a full-payment penalty when the rule requires it, and a later-purchase offer only when a retrieved page states one. We do not train \(f\), \(g\), or \(r\). \(H\) is the rule table, search is TF-IDF, and the model only reads pages \(H\) has allowed.

A user \(u\) holds cards \(C(u)\). The history of \(u\) shows only those cards, with date, item, merchant, and amount.

---

## V. Proposed Framework / Model

### A. Block diagram

```mermaid
flowchart TD
    A[Sign up / log in<br/>salted password] --> B[Cards selected for this account]
    B --> C[Purchase history<br/>date, card, item, store, amount]
    B --> D[New question]
    D --> E[Shopping sentence]
    D --> F[Claim event]
    D --> G[Compare my cards]
    E --> H[TF-IDF on 13 PDFs]
    H --> I[Quoted pages or 'not stated']
    G --> J[Rank from stored rules<br/>window, cap, trip delay, offer if stated]
    J --> K[Best card / even match / need more detail]
    F --> L{Hard filter H<br/>11 structured rules}
    L -->|fail| M[Not eligible<br/>no model]
    L -->|pass| N[Retrieve pages + neighbor page]
    N --> O[Grounded model<br/>JSON + checklist]
    O --> P[Eligible? quote, page, missing documents]
    M --> P
```

**Fig. 1.** BenefitScope system. Accounts, shopping search, claim decisions, and card ranking share one rule file and one set of downloaded guides.

Data files under the diagram:

| File | Role |
| --- | --- |
| `benefits_data.json` | Eleven rules: window or hours, caps, categories, exclusions, documents, payment rule, source note |
| `sources.json` | Thirteen guide records and URLs |
| `data/chunks.json` | Pages extracted from those PDFs, with issuer, card, and benefit tag when the heading is recognized |
| `data/transactions.json` | Four hundred synthetic labeled purchases |
| `data/users.json` | Desktop accounts. Passwords are salted PBKDF2-SHA256 hashes, not plain text |
| Phone keychain / AsyncStorage | Phone accounts and purchases. They stay on the device. |

### B. Sequence of one claim

```mermaid
sequenceDiagram
    actor User
    participant UI as Desktop or phone
    participant H as Hard filter
    participant R as TF-IDF retriever
    participant M as Grounded LLM
    User->>UI: Purchase, event, evidence
    UI->>H: x, card, benefit type
    alt H fails or benefit not offered
        H-->>UI: Not eligible, reason, no model
    else H passes
        H->>R: Search issuer + benefit, keep next page
        R->>M: Purchase + rule numbers + up to 3 quotes
        M-->>UI: JSON: eligible, quote, page
        UI->>UI: Force no if required documents are missing
        UI-->>User: Eligible or not, with page or rule reason
    end
```

**Fig. 2.** Sequence of a claim. The model is not called when the rule already fails.

### C. Processing steps

**Step 1 — Guides.** Each source is downloaded. A file that is not a PDF is skipped. Each page is read with pypdf. If a line is exactly a known heading (purchase protection, purchase security, damage and theft, return protection, trip delay, trip delay insurance, trip delay reimbursement), the following text is tagged with that benefit. Other text stays `general`.

**Step 2 — Rules and labels.** The same rule functions label the synthetic set and run the live filter. The event map is fixed: theft and damage map to purchase protection, a refused return maps to return protection, a flight delay maps to trip delay, and “none” maps to no benefit. About half of the 400 purchases are eligible. Boundary rows include day 120 versus day 121 and a delay on the threshold versus one hour below it.

**Step 3 — Account.** Signup asks for a name, a username, a password of at least six characters, and at least one card. On the desktop site, the starter history copies up to six distinct sample purchases for each selected card. The user can add a row: item, store, amount, date, and one of their cards. That row is marked as entered and is not copied to any other account. The phone app keeps the same fields on the device.

**Step 4 — Claim filter.** \(H\) checks card identity, event type, category, exclusions, positive amount, window or delay, and payment. Conditional evidence is applied only when it matches the event: a police report for theft, photos for damage. Items marked “if applicable” are not required by default.

**Step 5 — Retrieval.** Query tokens are weighted with TF-IDF. Pages are ranked by cosine similarity. The search can be limited by issuer and by benefit tag. For a claim, the next page is also kept, because exclusions often continue there. For a shopping sentence, three searches run: purchase protection, return protection, and the raw sentence (plus a topic query such as trip delay when the sentence is about a flight). Hits under a small score floor are dropped.

**Step 6 — Model read.** The prompt contains the purchase, the structured numbers, and at most three short quotes. Temperature is 0. The reply must be JSON. Calls are spaced by about eight seconds. If the provider returns “try again,” the call is retried. If required evidence is missing, the code sets eligible to no. If the model’s reason demands photos, a police report, or a receipt that the checklist does not list as missing, the rule stands. The decision source is recorded as model, hard check, or benefit rule.

**Step 7 — Shopping guard.** A next-purchase hit is kept only when the quote contains a discount, a statement credit, a next purchase, or a percent off. Word overlap alone is not enough, because “purchase” also appears on warranty pages.

**Step 8 — Card rank.** For a planned purchase the comparison scores each held card. Purchase protection uses a 120-day window target and a $10,000 cap ceiling. Return protection uses a 90-day window target and a $500 cap ceiling. A flight uses trip-delay hours (6-hour target) instead of the goods return. Filing-deadline points are small. A full-payment rule is a penalty, not a hard no. A later-purchase offer adds points only when a retrieved page states one. Jewelry that is not on a return list, used items, and final-sale wording change the rank through the stored exclusions.

### D. Procedure for one claim (pseudocode)

```text
function DECIDE(x, rules, index):
    b ← benefit type of x.event
    if b is none:
        return not eligible, source = hard check
    rule ← the record in rules for x.card and b
    if rule does not exist:
        return not eligible, "this card does not offer b"
    if H(x, rule) fails:
        return not eligible, with the failed check, source = hard check
    pages ← SEARCH(index, x, rule) plus the neighbor page
    reply ← MODEL(x, rule, pages)     # JSON, temperature 0
    if reply failed:
        return the rule's own yes/no, source = benefit rule
    missing ← documents the checklist requires and x does not have
    if missing is not empty:
        reply.eligible ← no
    if reply rejects only because of a document that is not in missing:
        restore the rule's decision
        source ← benefit rule
    return reply, with quote, page, and URL
```

### E. Card-ranking procedure (pseudocode)

```text
function RANK(sentence, cards, rules, retriever, amount):
    category ← parse category from the sentence (or from the Kind menu)
    if category is unknown and the sentence is not a purchase:
        return "Not a purchase"
    if category is unknown:
        return "Need more detail"
    for each card in cards:
        purchase ← score window, cap, filing, exclusions
        if category is travel:
            secondary ← score trip-delay hours, cap, payment rule
        else:
            secondary ← score return window, cap, payment rule
        offer ← 10 points only if retriever quotes a later-purchase discount
        score ← purchase + secondary + offer
    winners ← cards with the highest score
    if no winner:
        return "Need more detail"
    if one winner:
        return "Best card", with the window/cap reasons
    return "Even match"
```

### F. What the screens show

**Desktop (Streamlit).** After login the tabs are: My purchases, Ask about a purchase, Compare my cards, Check a purchase, Sample purchases, Benefit rules, Search the guides, and Source documents.

**Phone (Expo Go).** After login the tabs are Compare, Log, Cards, and Rules. Compare takes a written description, a photo, a screenshot, or speech, plus a kind and a price. Log records what was bought, the store, the amount, the date, and the card, and it shows how many days of purchase protection remain. Cards turns each held card on or off. Accounts on the phone stay on the phone.

**Fig. 3.** Phone log-in. The account stays on this phone. A desktop account does not sign in here.

![Phone log-in screen](report/figures/fig_ui_login.png)

**Fig. 4.** Compare tab. The description can be typed, taken as a photo, chosen from a screenshot, or spoken. Kind and price sit under those controls.

![Compare screen with photo, screenshot, and speak controls](report/figures/fig_ui_compare.png)

**Fig. 5.** Cards tab. All four cards are in play. The comparison uses only the cards left on.

![Cards tab with Chase, American Express, Citi, and Capital One](report/figures/fig_ui_cards.png)

**Fig. 6.** Adding a purchase on the Log tab. The row is a Sony TV, xyz store, $200, 13 December 2026, Chase Sapphire Preferred.

![Add-a-purchase form on the Log tab](report/figures/fig_ui_purchases.png)

**Fig. 7.** The log after the purchase is saved. Each row shows the day, the item, the card, the store and amount, and the purchase-protection days still left.

![Saved purchases on the Log tab](report/figures/fig_ui_purchase_list.png)

The HTTP API exposes the same two operations as the claim and shopping tabs: check one claim, and look up one shopping sentence.

---

## VI. Experimental Result and Discussion

### A. Model setting and protocol

| Item | Setting |
| --- | --- |
| Language | Python 3.9 for the desktop engine; TypeScript on Expo SDK 58 for the phone app |
| PDF extraction | pypdf; cryptography for encrypted Chase files |
| Retriever | In-project TF-IDF and cosine similarity. No embedding model. No FAISS index. |
| Reader model | Groq, `openai/gpt-oss-20b`, temperature 0, JSON object |
| Call spacing | About 8 seconds, with retries when the provider asks for a wait |
| Prompt size | At most three chunks, each truncated, to stay inside the token limit |
| Rules | 11 benefit records on 4 cards |
| Corpus at scoring time | Pages available for that recorded run |
| Corpus in the app now | 13 registered PDFs. Retrieval was not fully re-scored after the later Amex trip-delay files were tagged. |
| Labeled pool | 400 synthetic purchases |
| Eligibility sample | 28, stratified by benefit type and by the yes/no label (12 eligible, 16 not eligible) |
| Split | There is no training set. The model is not fine-tuned. |
| What “label” means | Computed by the same rule code as the filter. It is not a human rater and not a bank decision. |
| Comparison tests | Unit tests on four cards for a $200 television, a $2,000 television, an $8,000 ring, a flight, used items, and final sale |

Because nothing was trained, this section does not report a training curve or a validation curve. Those plots apply to a fitted classifier. Here the fitted part is the rule table, which is exact on the cases it encodes, and the measured parts are retrieval and the zero-shot reader.

### B. Evaluation measures

For eligibility, on the 28 purchases:

- **Accuracy:** share of rows where predicted yes/no equals the label.
- **Precision:** among predicted eligible rows, the share that are labeled eligible.
- **Recall:** among labeled eligible rows, the share predicted eligible.
- **F1:** the harmonic mean of precision and recall.
- A separate score on the 14 rows where the model was actually called, so fallbacks to the rule are not counted as model skill.

For retrieval, on the 11 rules:

- **Hit rate:** share of benefits for which search returned at least one page.
- **Context precision:** share of returned pages that match the labeled benefit or the next page, averaged only over queries that returned something.
- **Context recall:** share of published numbers (window days, “N hours,” dollar cap) found in the retrieved text. A benefit with no page scores zero.

### C. Eligibility results

| Slice | Count | Accuracy | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| All sampled purchases | 28 | 1.0 | 1.0 | 1.0 | 1.0 |
| Model was actually asked | 14 | 1.0 | 1.0 | 1.0 | 1.0 |
| Purchase protection | 8 | 1.0 | 1.0 | 1.0 | 1.0 |
| Return protection | 8 | 1.0 | 1.0 | 1.0 | 1.0 |
| Trip-delay insurance | 8 | 1.0 | 1.0 | 1.0 | 1.0 |

**Fig. 8.** Eligibility F1 is 1.00 on every reported slice. The score is a preliminary sample, not a production benchmark.

![Eligibility F1](report/figures/fig_eligibility_f1.png)

Decision source on the 28: hard check 13, model 14, benefit rule 1. The single benefit-rule case was a Chase return-protection call that the provider rejected with HTTP 400. The structured rule was used, and it matched the label.

**Fig. 9.** Who decided the 28 rows. Almost half never reached the model.

![Decision source](report/figures/fig_decision_source.png)

Confusion matrix for eligible versus not eligible on these 28 rows (12 labeled eligible, 16 labeled not eligible):

|  | Predicted eligible | Predicted not eligible |
| --- | ---: | ---: |
| Labeled eligible | 12 | 0 |
| Labeled not eligible | 0 | 16 |

**Fig. 10.** Confusion matrix. False positives are 0 and false negatives are 0 on this sample.

![Confusion matrix](report/figures/fig_confusion.png)

That statement is only as strong as a 28-row preliminary sample.

### D. Retrieval results

| Setup | Hit rate | Context precision | Context recall |
| --- | ---: | ---: | ---: |
| Benefit-type filter only | 0.727 | 1.000 | 0.591 |
| Filter plus the neighboring page | 1.000 | 0.727 | 0.636 |

**Fig. 11.** Adding the next page lifts hit rate and lowers precision. Context recall of the published numbers stays near 0.6.

![Retrieval metrics](report/figures/fig_retrieval.png)

In that recorded run, three benefits had no page tagged with their type: Chase Sapphire Preferred return protection, American Express Platinum trip-delay insurance, and Citi Strata Premier trip-delay insurance. Chase return protection is in the Sapphire guide but was not tagged, because the chunker only fires when the heading is its own line. Adding the next page lifts hit rate to 1.0 and lowers precision to 0.727, which means some extra pages are not about that benefit.

**Fig. 12.** Context recall of window days, delay hours, and dollar caps, by benefit. Zero means the published number was not in the retrieved text.

![Per-benefit recall](report/figures/fig_per_benefit_recall.png)

The app’s later corpus includes additional guides, among them American Express trip-delay PDFs that can now be tagged. The table above was not regenerated after that ingest. We report the recorded numbers and do not replace them with an unscored claim about the new files.

### E. Card-comparison results

The ranker is deterministic. The tests below are the stored-rule outcomes, not a user study.

| Planned purchase | Winner | Why |
| --- | --- | --- |
| $200 television | Chase Sapphire Preferred | 120-day purchase window and a return cap that still covers the full price. Citi has no return protection. |
| $2,000 television | Capital One Venture X | The $500 Chase item cap covers only part of a theft. Venture X still covers the full price and has return protection. |
| $8,000 ring | American Express Platinum and Capital One Venture X (even match) | Both cover the full purchase-protection cap. Return protection does not apply to jewelry on these rules. |
| Flight | Capital One Venture X | Trip delay starts at 6 hours. Chase starts at 12 hours. |
| Used television | Chase Sapphire Preferred | Purchase protection is excluded for used items; the rank follows return protection. |
| Unrelated text (“playing cricket”) | No card | Headline: Not a purchase. |

**Fig. 13.** Rank scores for four planned purchases. Red bars are the winners.

![Comparison ranks](report/figures/fig_compare_rank.png)

A later-purchase discount is not invented. On the current guides the comparison says that no uploaded page states a discount, and that line does not change the rank. A unit test with a fake offer page adds the ten offer points only to the card whose guide states the credit.

### F. Discussion

The eligibility result is real on this sample and easy to over-read. Almost half of the rows (13 of 28) were decided by the hard filter. Those rows test the rule code, which is also the code that wrote the labels, so agreement there is expected. The informative rows are the 14 that reached the model. They also matched, after two guards were added.

On an earlier paced run, the model rejected two theft claims because damage photos were not attached. The checklist requires photos for damage, not for theft. The prompt now says so, and a rejection that rests only on that extra document is overridden. The guard was kept narrow so that a genuine “insufficient evidence” reason is not wiped out.

Citations are still uneven. Some answers quote a sentence from the PDF. Others have quoted a field name from the rule JSON and a marketing URL. That is a failure of the reader step even when yes/no is correct. It is listed as remaining work, not as a solved citation problem.

Shopping search behaves differently from the claim score. A television sentence and a flight sentence cite different pages. A flight sentence brings trip-delay pages into the other-pages group. A next-purchase query on the current guides returns no offer. That empty result is the correct behavior.

Account behavior was checked with unit tests: a signup copies sample rows only for the selected cards, a wrong password does not log in, and a purchase typed on one account does not appear on another. The phone comparison agrees with the desktop ranker on the sample cases above. The phone signup, login, and purchase list were exercised in a browser preview of Expo web.

### G. Threats to validity

- Labels and the filter share one implementation. They cannot disagree on a hard check unless one of them has a bug. The model-asked slice is the fairer test, and it is only 14 rows.
- Synthetic merchants and amounts are not a cardholder’s real statement.
- The Citi guide in the registry is a third-party copy, flagged that way in the source list. It should be replaced with an official file before any real use.
- Retrieval metrics and the live 13-PDF index are not from the same frozen snapshot.
- No user study was run. We did not measure whether a holder would trust or understand the quote.
- Phone accounts are not the desktop accounts. A username created on the site will not log in on the phone.

---

## VII. Conclusion and Future Directions

BenefitScope shows a cited yes or no for purchase protection, return protection, and trip-delay insurance on four cards, and it ranks those cards for a purchase that has not been made yet. Hard rules run first. A language model is called only when a benefit is still possible, and it is not allowed to invent a dollar limit. On 28 labeled purchases the eligibility decision matched the rule every time. Retrieval of the published numbers did not: context recall stayed near 0.6. The comparison does not invent a later-purchase discount. The screens are a prototype for a signed-in person, not a bank connection.

**Future work.** Replace TF-IDF with a dense index while keeping the same chunk and citation contract. Re-score retrieval on the full 13-PDF corpus. Ask a human rater, not only the rule code, on a larger claim sample. Put a real later-purchase offer in the corpus only when an issuer page states one. Share one account store between the desktop site and the phone, behind a login that is not exposed on a public tunnel. Replace the third-party Citi file with an official guide.

---

## Appendix A. Encoded benefit numbers

| Card | Purchase protection | Return protection | Trip delay |
| --- | --- | --- | --- |
| Chase Sapphire Preferred | 120 days, $500 / item, $50,000 / year | 90 days, $500 / item, $1,000 / year | 12 hours, $500 / trip |
| American Express Platinum | 90 days, $10,000 / item | 90 days, $300 / item; jewelry not listed | 6 hours, $500 / trip |
| Citi Strata Premier | 90 days, $10,000 / item | Not offered | 6 hours, $500 / trip |
| Capital One Venture X | 90 days, $10,000 / item; full fare on the card | 90 days, $300 / item; full fare on the card | 6 hours, $500 / trip; full fare on the card |

These figures are the stored rules used by labels, the filter, and the ranker. They are not a bank decision.

## Appendix B. Software inventory

| Piece | Path / stack |
| --- | --- |
| Rule table | `benefits_data.json` |
| Claim reasoner | `eligibility/reasoner.py` |
| Card ranker | `eligibility/compare_cards.py` |
| Retriever | `retriever.py` |
| Desktop UI | Streamlit, `frontend/app.py` |
| HTTP API | FastAPI, `api/main.py` |
| Phone app | Expo SDK 58, `mobile/` |
| Evaluation | `eval/results.json`, `eval/results_summary.md` |

---

## Acknowledgment

The authors thank the project guide and the panel for comments on the mid-term review. Benefit-guide PDFs remain the property of their issuers. This prototype does not speak for Chase, American Express, Citi, or Capital One.

---

## References

[1] P. Lewis, E. Perez, A. Piktus, F. Petroni, V. Karpukhin, N. Goyal, H. Küttler, M. Lewis, W. Yih, T. Rocktäschel, S. Riedel, and D. Kiela, “Retrieval-augmented generation for knowledge-intensive NLP tasks,” in *Adv. Neural Inf. Process. Syst.*, 2020.

[2] V. Karpukhin, B. Oğuz, S. Min, P. Lewis, L. Wu, S. Edunov, D. Chen, and W. Yih, “Dense passage retrieval for open-domain question answering,” in *Proc. EMNLP*, 2020.

[3] S. Robertson and H. Zaragoza, “The probabilistic relevance framework: BM25 and beyond,” *Found. Trends Inf. Retrieval*, vol. 3, no. 4, pp. 333–389, 2009.

[4] Z. Chen, W. Chen, C. Smiley, S. Shah, I. Borova, D. Langdon, R. Moussa, M. Beane, T.-H. Huang, B. Routledge, and W. Y. Wang, “FinQA: A dataset of numerical reasoning over financial data,” in *Proc. EMNLP*, 2021.

[5] S. Es, J. James, L. Espinosa-Anke, and S. Schockaert, “RAGAS: Automated evaluation of retrieval augmented generation,” arXiv:2309.15217, 2023.

[6] Chase, “Chase Sapphire Preferred guide to benefits.” [Online]. Available: https://www.chase.com/

[7] American Express, “Platinum Card guide to benefits.” [Online]. Available: https://www.americanexpress.com/

[8] Citi, “Citi Strata Premier benefits materials” (third-party copy in this corpus; replace with an official file before any real use).

[9] Capital One, “Venture X guide to benefits.” [Online]. Available: https://www.capitalone.com/
