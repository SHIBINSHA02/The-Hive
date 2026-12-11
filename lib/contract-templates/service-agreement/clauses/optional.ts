/**
 * optional.ts
 * -----------
 * Add-on clauses ("Protections" in step 5 of the builder). Each is included only when the user turns it
 * on, and each has its own fields (placeholders.ts, `clause: "<id>"`) that are prefilled with sensible
 * defaults when it is turned on. Titles and plain-English summaries for the builder are in clauseCatalog.ts.
 *
 * Same text syntax as core.ts ({{KEY}}, {{#if ...}}).
 */

export const optionalClauses = {
  acceptance: `
ACCEPTANCE AND WARRANTY

1. Party A shall review each Deliverable within {{ACCEPTANCE_PERIOD_DAYS}} days of receiving it and shall either accept it in writing or give Party B a written list of the ways in which it does not meet this Agreement.

2. Party B shall correct the listed issues and resubmit the Deliverable. The fees include {{REVISION_ROUNDS}} rounds of revisions per Deliverable; further revisions shall be charged at rates agreed in writing.

3. A Deliverable is treated as accepted if Party A does not respond within the review period, or if Party A uses it in its business.

4. Party B warrants that each Deliverable will conform to this Agreement for {{WARRANTY_PERIOD_DAYS}} days after acceptance, and shall correct any defect reported during that period free of charge.
`,

  indemnification: `
INDEMNIFICATION

{{#if INDEMNITY_TYPE=Mutual}}1. Each Party (the "Indemnifying Party") shall indemnify, defend, and hold harmless the other Party, its directors, employees, and agents from and against any third-party claims, damages, liabilities, losses, and expenses (including reasonable legal fees) arising out of:{{/if}}{{#if INDEMNITY_TYPE=Party B indemnifies Party A}}1. Party B (the "Indemnifying Party") shall indemnify, defend, and hold harmless Party A, its directors, employees, and agents from and against any third-party claims, damages, liabilities, losses, and expenses (including reasonable legal fees) arising out of:{{/if}}{{#if INDEMNITY_TYPE=Party A indemnifies Party B}}1. Party A (the "Indemnifying Party") shall indemnify, defend, and hold harmless Party B, its directors, employees, and agents from and against any third-party claims, damages, liabilities, losses, and expenses (including reasonable legal fees) arising out of:{{/if}}{{#if !INDEMNITY_TYPE}}1. Indemnity ({{INDEMNITY_TYPE}}) applies to any third-party claims, damages, liabilities, losses, and expenses arising out of:{{/if}}
   (a) a breach of this Agreement by the Indemnifying Party,
   (b) the negligence or wilful misconduct of the Indemnifying Party, or
   (c) a violation of applicable laws or regulations by the Indemnifying Party.

2. The Party seeking indemnity shall notify the Indemnifying Party in writing within {{INDEMNITY_NOTICE_DAYS}} days of becoming aware of a claim, allow the Indemnifying Party to control its defence, and cooperate reasonably in that defence.

3. The Party seeking indemnity shall not settle any claim without the Indemnifying Party's prior written consent.
`,

  data_protection: `
DATA PROTECTION

1. Each Party shall comply with {{DATA_PROTECTION_LAW}} when processing personal data in connection with this Agreement.

2. Party B shall process personal data received from Party A only to perform the Services and in accordance with Party A's documented instructions, and shall take appropriate technical and organisational measures to protect it.

3. Party B shall notify Party A in writing within {{DATA_BREACH_NOTICE_HOURS}} hours of becoming aware of any unauthorised access to, loss of, or disclosure of such personal data, and shall cooperate with Party A to contain and remedy it.

4. On termination of this Agreement, Party B shall delete or return all such personal data at Party A's choice, unless the law requires it to be kept.

{{#if DPA_REQUIRED=Yes}}5. The Parties shall sign a separate Data Processing Agreement before any personal data is shared, and that agreement shall prevail over this section where they conflict.{{/if}}
`,

  non_solicitation: `
NON-SOLICITATION

{{#if NON_SOLICIT_SCOPE=Employees, contractors and clients}}1. During the term of this Agreement and for {{NON_SOLICIT_MONTHS}} months after it ends, neither Party shall, directly or indirectly, solicit or attempt to hire any employee or contractor of the other Party, or solicit any client of the other Party with whom it dealt under this Agreement, without the other Party's prior written consent.{{else}}1. During the term of this Agreement and for {{NON_SOLICIT_MONTHS}} months after it ends, neither Party shall, directly or indirectly, solicit or attempt to hire any employee or contractor of the other Party with whom it dealt under this Agreement, without the other Party's prior written consent.{{/if}}

2. General job advertisements that are not targeted at the other Party's personnel shall not breach this section.
`,

  force_majeure: `
FORCE MAJEURE

1. Neither Party shall be liable for any failure or delay in performing this Agreement (other than an obligation to pay money) caused by events beyond its reasonable control, including acts of God, natural disasters, war, terrorism, civil unrest, government actions, strikes, pandemics, or failures of internet or utility providers.

2. The affected Party shall notify the other Party in writing within {{FORCE_MAJEURE_NOTICE_DAYS}} days of the start of the event, describing it and its expected duration, and shall take reasonable steps to resume performance.

3. If the event continues for more than {{FORCE_MAJEURE_TERMINATION_DAYS}} days, either Party may terminate this Agreement by written notice, and Party A shall pay for Services properly performed up to the termination date.
`,

  assignment: `
ASSIGNMENT

{{#if ASSIGNMENT_POLICY=Prior written consent required}}Neither Party may assign or transfer its rights or obligations under this Agreement without the prior written consent of the other Party, which shall not be unreasonably withheld, except to a successor in a merger, acquisition, or sale of substantially all of its assets that agrees in writing to be bound by this Agreement.{{/if}}{{#if ASSIGNMENT_POLICY=Free transfer to affiliates and successors}}Either Party may assign this Agreement without the other Party's consent to an affiliate or to a successor in a merger, acquisition, or sale of substantially all of its assets, provided it notifies the other Party in writing and the assignee agrees to be bound by this Agreement. Any other assignment requires the other Party's prior written consent.{{/if}}{{#if ASSIGNMENT_POLICY=No transfer allowed}}Neither Party may assign, transfer, or subcontract any of its rights or obligations under this Agreement. Any attempt to do so shall be void.{{/if}}{{#if !ASSIGNMENT_POLICY}}Assignment: {{ASSIGNMENT_POLICY}}{{/if}}
`,
} as const;

export type OptionalClauseId = keyof typeof optionalClauses;
