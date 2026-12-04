import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { convertToModelMessages, stepCountIs, streamText, type UIMessage } from "ai";
import { createSystemPrompt } from "@/lib/prompts";
import { createSearchPortfolioTool } from "@/lib/rag";
import db from "@/lib/db";

import config from "config.json";

const openRouter = createOpenRouter({ apiKey: process.env.OPENROUTER_API_KEY });
const embeddingModel = openRouter.textEmbeddingModel(config["EMBEDDING_MODEL_NAME"]);

export const maxDuration = 30;

export async function POST(req: Request) {
    const { messages }: { messages: UIMessage[] } = await req.json();

    const model: any = openRouter(config["LLM_MODEL_NAME"]);
    const result = streamText({
        model,
        system: createSystemPrompt(),
		messages: await convertToModelMessages(messages),
        tools: {
            searchPortfolio: createSearchPortfolioTool(embeddingModel, db)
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
