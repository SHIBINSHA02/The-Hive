import { getGeminiEmbedding, geminiChat } from "@/lib/gemini";
import Contract from "@/db/models/Contract";
import Financial from "@/db/models/Finance";

export const handleChatLogic = async (
    prompt: string,
    accessConditions: Record<string, unknown>[],
    contractId?: string
): Promise<string> => {

    try {

        // -----------------------------
        // 0. Basic greeting handling
        // -----------------------------

        const normalized = prompt.trim().toLowerCase();

        const greetings = [
            "hi",
            "hello",
            "hey",
            "hlo",
            "good morning",
            "good evening"
        ];

        if (greetings.includes(normalized)) {
            return "Hello! I'm your Hive Assistant. Ask me anything about your contracts, deadlines, or payments.";
        }

        // -----------------------------
        // 1. Fetch contract context via Vector Search
        // -----------------------------

        let docs: any[] = [];
        const promptEmbedding = await getGeminiEmbedding(prompt);

        if (contractId) {
            // User requested: User question is embedded; vector search runs with a filter so only that contract's content is used.
            if (promptEmbedding.length > 0) {
                try {
                    docs = await Contract.aggregate([
                        {
                            $vectorSearch: {
                                index: "hive_index",
                                path: "embeddings",
                                queryVector: promptEmbedding,
                                numCandidates: 100,
                                limit: 5,
                                filter: { contractId: contractId }
                            }
                        },
                        { $match: { $or: accessConditions } },
                        { $project: { _id: 1, contractId: 1, contractTitle: 1, contractContent: 1, summary: 1, contractStatus: 1 } }
                    ]);
                } catch (e) {
                    console.error("Vector search failed (possibly index missing filter field), falling back:", e);
                }
            }

            // Fallback if vector search didn't return results
            if (!docs || docs.length === 0) {
                const contract = await Contract.findOne({ 
                    contractId, 
                    $or: accessConditions 
                }).select("_id contractId contractTitle contractContent summary contractStatus");
                
                if (contract) docs = [contract];
            }
        } else {
            // Global search across multiple contracts using Vector Search
            if (promptEmbedding.length > 0) {
                try {
                    docs = await Contract.aggregate([
                        {
                            $vectorSearch: {
                                index: "hive_index",
                                path: "embeddings",
                                queryVector: promptEmbedding,
                                numCandidates: 100,
                                limit: 10
                            }
                        },
                        { $match: { $or: accessConditions } },
                        { $project: { _id: 1, contractId: 1, contractTitle: 1, summary: 1, contractStatus: 1, keypoints: 1 } }
                    ]);
                } catch (e) {
                    console.error("Global vector search failed, falling back:", e);
                }
            }

            // Fallback for global search
            if (!docs || docs.length === 0) {
                docs = await Contract.find({
                    $or: accessConditions
                }).select("_id contractId contractTitle summary contractStatus keypoints");
            }
        }

        console.log("Contract context results:", docs.length);


        // -----------------------------
        // 2. Handle no results safely
        // -----------------------------

        if (!docs || docs.length === 0) {
            return "I couldn't find any relevant contracts for your account.";
        }


        // -----------------------------
        // 3. Build contract context with Finance Data
        // -----------------------------

        const contextPromises = docs.map(async (d) => {
            const finance = await Financial.findOne({ contract: d._id });
            
            let financeText = "No financial data available.";
            if (finance) {
                const ms = finance.milestones?.length 
                    ? finance.milestones.map((m: any) => `- ${m.title || 'Milestone'}: ${m.amount} (Paid: ${m.isPaid})`).join("\n  ")
                    : "None";
                
                financeText = `
Total Amount: ${finance.totalAmount} ${finance.currency || "INR"}
Paid Amount: ${finance.paidAmount} ${finance.currency || "INR"}
Due Amount: ${finance.dueAmount} ${finance.currency || "INR"}
Payment Status: ${finance.paymentStatus}
Milestones:
  ${ms}
`.trim();
            }

            return `
Contract Title: ${d.contractTitle}
Status: ${d.contractStatus}
Summary: ${d.summary || "No summary available"}
${d.contractContent ? `\nContent:\n${d.contractContent}` : `\nKeypoints:\n${d.keypoints?.join(", ") || "None"}`}

Financial Details:
${financeText}
`;
        });

        const contextTextArray = await Promise.all(contextPromises);
        const contextText = contextTextArray.join("\n--------------------\n");


        // -----------------------------
        // 4. Generate answer with Gemini
        // -----------------------------

        // We explicitly tell Gemini it now has access to ALL contracts if we are in global mode
        // User requested: "Retrieved contract text is the only context; the model must answer only from it."
        const finalPrompt = `
You are Hive AI, a professional legal and financial contract assistant.

CRITICAL INSTRUCTION: You MUST answer ONLY using the exact contract context provided below.
The retrieved contract text is your ONLY source of truth. You must answer solely from it.
If the answer is not explicitly found in the context provided below, you MUST say exactly: "I don't have that information in your contracts."
Do not make assumptions, do not use outside knowledge.

--------------------
CONTRACT CONTEXT:
${contextText}
--------------------

USER QUESTION:
${prompt}

ANSWER:
`;

        // We bypass the older \`geminiChat\` memory limitations and pass the full explicit prompt
        const response = await geminiChat(finalPrompt, "");

        return response;


    } catch (error: any) {

        console.error("Chat Logic Error:", error);

        return "An error occurred while processing your request.";
    }
};
