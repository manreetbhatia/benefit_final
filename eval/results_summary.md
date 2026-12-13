# Preliminary evaluation

Transactions are synthetic. Benefit rules and policy guides are real.

## Retrieval

| Setup | Hit rate | Context precision | Context recall |
| --- | ---: | ---: | ---: |
| Benefit-type filter only | 0.818 | 1.000 | 0.818 |
| Filter plus the neighboring page | 1.000 | 0.818 | 0.818 |

Hit rate is the share of benefit records for which search returned at least one page.
Context precision is the share of those pages that belong to the labeled benefit, or the page next to it. It is averaged only over searches that returned something.
Context recall is the share of published numbers from the benefit record - day window, delay hours, dollar cap - found in the retrieved text. A benefit with no retrieved page scores zero.

These benefits had no page tagged with that benefit type:

- Chase Sapphire Preferred return_protection
- Citi Strata Premier trip_delay_insurance

A miss here means the ingested PDF for that card does not contain that benefit. Chase Sapphire Preferred's guide has purchase protection and trip delay, not return protection. The Citi guide has Damage & Theft Purchase Protection, not trip delay.

Eligibility accuracy was not run.