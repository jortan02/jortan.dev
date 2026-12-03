import { InferenceClient } from "@huggingface/inference";
import { QdrantClient } from "@qdrant/js-client-rest";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { convertToModelMessages, stepCountIs, streamText, type UIMessage } from "ai";
import { createSystemPrompt } from "@/lib/prompts";
import { createSearchPortfolioTool } from "@/lib/rag";

import config from "config.json";

const hf = new InferenceClient(process.env.HUGGINGFACE_API_KEY);
const qdrant = new QdrantClient({
	url: process.env.QDRANT_URL,
	apiKey: process.env.QDRANT_API_KEY,
});
const openRouter = createOpenRouter({ apiKey: process.env.OPENROUTER_API_KEY });

export const maxDuration = 30;

export async function POST(req: Request) {
    const { messages }: { messages: UIMessage[] } = await req.json();

    const model: any = openRouter(config["LLM_MODEL_NAME"]);
    const result = streamText({
        model,
        system: createSystemPrompt(),
		messages: await convertToModelMessages(messages),
        tools: {
            searchPortfolio: createSearchPortfolioTool(hf, qdrant)
        },
		providerOptions: {
			openrouter: {
				reasoning: {
					max_tokens: 128,
				},
			},
		},
		stopWhen: stepCountIs(5),
	});

	return result.toUIMessageStreamResponse();
}
