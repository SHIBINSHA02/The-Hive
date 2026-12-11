/**
 * core.ts
 * -------
 * Clauses included in every Service Agreement, in no particular order (structure.ts sets the order).
 *
 * Text syntax (resolved by generator.ts before values are filled in):
 *   {{KEY}}                              the field's value ([MISSING: KEY] while empty)
 *   {{#if KEY}} … {{else}} … {{/if}}     when KEY is filled
 *   {{#if !KEY}} … {{/if}}               when KEY is empty
 *   {{#if KEY=Some value}} … {{/if}}     when KEY is exactly "Some value" (one of a select's options)
 * Blocks nest. Numbered items ("1. ", "2. ") at the start of a line are renumbered after conditions are
 * resolved, so an item that drops out leaves no gap.
 *
 * Every section starts with an ALL-CAPS heading line (except the title, the parties and the signatures):
 * the reader, the outline and the Clauses tab use it.
 */

export const coreClauses = {
  title: `
{{AGREEMENT_TITLE}}
`,

  parties: `
This Agreement ("Agreement") is entered into by and between:

1. {{PARTY_A_NAME}}, a {{PARTY_A_TYPE}}, having its principal address at {{PARTY_A_ADDRESS}} ("Party A" or the "Client"),

and

2. {{PARTY_B_NAME}}, a {{PARTY_B_TYPE}}, having its principal address at {{PARTY_B_ADDRESS}} ("Party B" or the "Contractor").

Party A and Party B may individually be referred to as a "Party" and collectively as the "Parties".
`,

  effective_date: `
EFFECTIVE DATE

This Agreement shall become effective as of {{EFFECTIVE_DATE}} ("Effective Date").
`,

  background: `
BACKGROUND (RECITALS)

WHEREAS, Party A desires to engage Party B to provide certain services and deliverables; and

WHEREAS, Party B agrees to provide such services under the terms and conditions set forth in this Agreement;

NOW, THEREFORE, in consideration of the mutual promises and covenants contained herein, the Parties agree as follows.
`,

  definitions: `
DEFINITIONS

For the purpose of this Agreement, the following terms shall have the meanings set forth below:

1. "Services" means the work and tasks described in the Scope of Services section of this Agreement.

2. "Deliverables" means the output or results to be provided by Party B under this Agreement, as listed in the Scope of Services section.

3. "Confidential Information" means any non-public information disclosed by one Party to the other Party, whether in written, oral, electronic, or any other form, that is marked confidential or reasonably should be understood to be confidential.

4. "Work Product" means all deliverables, documentation, designs, code, reports and other materials created by Party B in performing the Services.

5. "Business Day" means a day other than a Saturday, Sunday or public holiday at the place of Party A's principal address.
`,

  scope_of_services: `
SCOPE OF SERVICES

1. Party B agrees to provide the following Services:

   {{SERVICE_DESCRIPTION}}

2. The Deliverables under this Agreement are:

   {{DELIVERABLES}}

3. Unless otherwise agreed in writing, the Services shall be performed at: {{SERVICE_LOCATION}}.

4. Party B shall perform the Services in a professional and workmanlike manner and shall use reasonable skill, care, and diligence consistent with industry standards.

5. Any work outside the scope described above shall be agreed in writing, including its fees and timeline, before it begins.
`,

  payment_terms: `
PAYMENT TERMS

1. In consideration of the Services, Party A agrees to pay Party B a total of {{PAYMENT_AMOUNT}} {{PAYMENT_CURRENCY}}.

2. Payment Schedule:
   {{PAYMENT_SCHEDULE}}

3. Payment Method: {{PAYMENT_METHOD}}.

4. Party A shall pay each invoice within {{INVOICE_DUE_DAYS}} days of receiving it.

{{#if LATE_PAYMENT_INTEREST}}5. Late Payment: Any amount not paid when due shall carry interest at {{LATE_PAYMENT_INTEREST}} from the due date until it is paid in full.{{/if}}

6. Taxes: {{#if TAXES_DESCRIPTION}}{{TAXES_DESCRIPTION}}{{else}}Each Party shall be responsible for its own taxes arising under this Agreement.{{/if}}
`,

  expenses: `
EXPENSES

{{#if EXPENSES_POLICY=Reimbursed with prior written approval}}1. Party A shall reimburse Party B for reasonable out-of-pocket expenses incurred in performing the Services, provided that each expense was approved by Party A in writing before it was incurred.

2. Party B shall submit receipts or other supporting documentation with each reimbursement claim, and Party A shall pay approved claims together with the next invoice.{{/if}}{{#if EXPENSES_POLICY=Included in the fee}}1. The fees set out in this Agreement include all costs and expenses incurred by Party B in performing the Services.

2. Party B shall not be entitled to reimbursement of any expense unless Party A has agreed to it in writing in advance.{{/if}}{{#if !EXPENSES_POLICY}}{{EXPENSES_POLICY}}{{/if}}
`,

  confidentiality: `
CONFIDENTIALITY

1. Each Party agrees that during the term of this Agreement and for a period of {{CONFIDENTIALITY_TERM}} thereafter, it shall not disclose, share, or make available any Confidential Information of the other Party to any third party without prior written consent.

2. The receiving Party shall use the Confidential Information solely for the purpose of fulfilling its obligations under this Agreement.

3. Confidential Information shall not include information that:
   (a) is publicly available through no fault of the receiving Party,
   (b) was lawfully known to the receiving Party prior to disclosure,
   (c) is independently developed without reference to the Confidential Information, or
   (d) is disclosed under legal obligation, provided the disclosing Party is notified in advance where permitted.

4. Upon termination of this Agreement, the receiving Party shall return or destroy all Confidential Information upon request.
`,

  intellectual_property: `
INTELLECTUAL PROPERTY

{{#if IP_OWNERSHIP_MODEL=Client owns all work product}}1. Upon full payment of the fees due under this Agreement, all right, title and interest in the Work Product, including all intellectual property rights, shall vest in Party A.

2. Party B hereby assigns to Party A, with effect from such payment, all intellectual property rights in the Work Product and shall sign any document reasonably required to record that assignment.{{/if}}{{#if IP_OWNERSHIP_MODEL=Contractor owns, client gets a licence}}1. Party B shall retain all right, title and interest in the Work Product, including all intellectual property rights.

2. Upon full payment of the fees due under this Agreement, Party B grants Party A a non-exclusive, perpetual, worldwide, royalty-free licence to use, copy and modify the Work Product for Party A's own business purposes.{{/if}}{{#if IP_OWNERSHIP_MODEL=Jointly owned}}1. The Work Product, including all intellectual property rights in it, shall be jointly owned by the Parties in equal shares.

2. Each Party may use the Work Product for its own business purposes without accounting to the other, but neither Party may license or assign its share to a third party without the other Party's prior written consent.{{/if}}{{#if !IP_OWNERSHIP_MODEL}}1. Ownership of the Work Product: {{IP_OWNERSHIP_MODEL}}{{/if}}

3. Each Party retains ownership of the materials, tools and know-how it owned before the Effective Date ("Pre-existing Materials"). Where Pre-existing Materials of Party B are included in the Work Product, Party B grants Party A a non-exclusive licence to use them as part of the Work Product.

4. Party B shall not knowingly infringe any third-party intellectual property rights while performing the Services.
`,

  term_and_termination: `
TERM AND TERMINATION

1. Term: This Agreement shall commence on {{START_DATE}} and shall remain in effect until {{END_DATE}}, unless terminated earlier in accordance with this section.

{{#if CONTRACT_TERM_DESCRIPTION}}2. Renewal and Extension: {{CONTRACT_TERM_DESCRIPTION}}{{/if}}

3. Termination for Convenience: Either Party may terminate this Agreement for any reason by giving the other Party at least {{TERMINATION_NOTICE_DAYS}} days' written notice.

4. Termination for Cause: Either Party may terminate this Agreement with immediate effect by written notice if the other Party materially breaches this Agreement and fails to remedy that breach within {{CURE_PERIOD_DAYS}} days of receiving written notice describing it.

5. Effect of Termination: Upon termination, Party B shall stop providing the Services and deliver all completed and in-progress Work Product, and Party A shall pay Party B for Services properly performed up to the termination date.

6. The sections on Confidentiality, Intellectual Property, Limitation of Liability and Dispute Resolution shall survive termination of this Agreement.
`,

  limitation_of_liability: `
LIMITATION OF LIABILITY

1. To the maximum extent permitted by applicable law, neither Party shall be liable to the other Party for any indirect, incidental, special, consequential, or punitive damages, including loss of profits, business interruption, or loss of data, arising out of or related to this Agreement.

2. The total liability of either Party for all claims arising under this Agreement shall not exceed {{LIABILITY_CAP}}.

3. This limitation shall not apply to:
   (a) fraud or wilful misconduct,
   (b) breach of confidentiality obligations,
   (c) infringement of intellectual property rights, or
   (d) amounts due under payment obligations.
`,

  dispute_resolution: `
DISPUTE RESOLUTION

1. In the event of any dispute, controversy, or claim arising out of or relating to this Agreement, the Parties shall first attempt to resolve it amicably through good faith negotiations between their authorised representatives.

{{#if DISPUTE_RESOLUTION_METHOD=Arbitration}}2. If the dispute is not resolved within 30 days of either Party notifying the other of it, it shall be referred to and finally resolved by arbitration before a sole arbitrator appointed by mutual agreement of the Parties.

3. The seat of arbitration shall be {{ARBITRATION_LOCATION}}. The arbitration shall be conducted in English, and the award shall be final and binding on the Parties.{{/if}}{{#if DISPUTE_RESOLUTION_METHOD=Mediation, then arbitration}}2. If the dispute is not resolved within 30 days of either Party notifying the other of it, the Parties shall refer it to mediation by a mediator they agree on.

3. If the dispute is not resolved within 30 days of the start of mediation, it shall be referred to and finally resolved by arbitration before a sole arbitrator. The seat of arbitration shall be {{ARBITRATION_LOCATION}}, the arbitration shall be conducted in English, and the award shall be final and binding.{{/if}}{{#if DISPUTE_RESOLUTION_METHOD=Courts}}2. If the dispute is not resolved within 30 days of either Party notifying the other of it, either Party may bring proceedings before the competent courts of {{GOVERNING_LAW_STATE}}, {{GOVERNING_LAW_COUNTRY}}, which shall have exclusive jurisdiction.{{/if}}{{#if !DISPUTE_RESOLUTION_METHOD}}2. Unresolved disputes shall be settled through: {{DISPUTE_RESOLUTION_METHOD}}{{/if}}

4. Nothing in this section prevents either Party from seeking urgent interim relief from a competent court.
`,

  governing_law: `
GOVERNING LAW

This Agreement shall be governed by and construed in accordance with the laws of {{GOVERNING_LAW_STATE}}, {{GOVERNING_LAW_COUNTRY}}, without regard to its conflict of law principles.
`,

  notices: `
NOTICES

1. Any notice under this Agreement shall be in writing and delivered by the following method: {{NOTICE_METHOD}}.

2. Notices to Party A shall be sent to:
   {{NOTICE_ADDRESS_PARTY_A}}

3. Notices to Party B shall be sent to:
   {{NOTICE_ADDRESS_PARTY_B}}

{{#if NOTICE_METHOD=Email}}4. A notice sent by email is treated as received on the Business Day it is sent, unless the sender receives an automated message that it was not delivered.{{else}}4. A notice is treated as received on the date of delivery recorded by the postal or courier service.{{/if}}

5. Either Party may change its notice address by giving notice to the other Party in accordance with this section.
`,

  amendments: `
AMENDMENTS

This Agreement may be amended, modified, or supplemented only by a written document signed by both Parties.
`,

  severability: `
SEVERABILITY

If any provision of this Agreement is found to be invalid, illegal, or unenforceable, that provision shall be limited to the minimum extent necessary, and the remaining provisions shall remain in full force and effect.
`,

  entire_agreement: `
ENTIRE AGREEMENT

This Agreement constitutes the entire understanding between the Parties with respect to its subject matter and supersedes all prior agreements, negotiations, representations, and understandings, whether written or oral.
`,

  signatures: `
IN WITNESS WHEREOF, the Parties have executed this Agreement as of the Effective Date.

------------------------------------
PARTY A: {{PARTY_A_NAME}}

Authorized Signatory: {{PARTY_A_SIGNATORY_NAME}}
Title: {{PARTY_A_SIGNATORY_TITLE}}
Email: {{PARTY_A_EMAIL}}

Signature: {{PARTY_A_SIGNATURE}}
Date: {{EFFECTIVE_DATE}}


------------------------------------
PARTY B: {{PARTY_B_NAME}}

Authorized Signatory: {{PARTY_B_SIGNATORY_NAME}}
Title: {{PARTY_B_SIGNATORY_TITLE}}
Email: {{PARTY_B_EMAIL}}

Signature: {{PARTY_B_SIGNATURE}}
Date: {{EFFECTIVE_DATE}}
`,
} as const;

export type CoreClauseId = keyof typeof coreClauses;
