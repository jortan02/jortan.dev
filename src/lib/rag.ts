import { Pool } from "pg";
import { embed, tool, type EmbeddingModel } from "ai";
import { z } from "zod";
import config from "config.json";

/**
 * Creates the searchPortfolio tool with its full definition and execution logic.
 * @param embeddingModel - The embedding model used to embed the search query.
 * @param db - The Postgres connection pool.
 * @returns The complete tool definition for the Vercel AI SDK.
 */
export function createSearchPortfolioTool(
  embeddingModel: EmbeddingModel,
  db: Pool
) {
  return tool({
    description: "Look up projects in Jordan's portfolio.",
    inputSchema: z.object({
      query: z.string().describe("The search keyword or phrase."),
    }),
    execute: async ({ query }: { query: string }): Promise<string[] | string> => {
      try {
        const { embedding } = await embed({
          model: embeddingModel,
          value: query,
        });

        const { rows } = await db.query(
          `SELECT page_content FROM ${config["TABLE_NAME"]} ORDER BY embedding <=> $1::vector LIMIT 5`,
          [`[${embedding.join(",")}]`]
        );

        return rows.map((row) => row.page_content as string);
      } catch (error) {
        console.error(error);
        return "Error searching the portfolio. Please try again later.";
      }
    },
  });
}
