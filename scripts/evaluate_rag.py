import os
import json
import requests
import pandas as pd
from dotenv import load_dotenv
from ragas.evaluation import evaluate
from ragas.metrics import (
    faithfulness,
    answer_relevancy,
    context_recall,
    context_precision,
)
from langchain_openai import ChatOpenAI
from langchain_huggingface import HuggingFaceEmbeddings
from datasets import Dataset, Features, Value, Sequence

from ragas.llms import LangchainLLMWrapper
from ragas.embeddings import LangchainEmbeddingsWrapper

load_dotenv(".env.local")

with open("config.json", "r") as f:
    config = json.load(f)

# Set up the judge LLM and embeddings
judge_llm_langchain = ChatOpenAI(
    model=config["JUDGE_LLM_MODEL_NAME"],
    openai_api_key=os.getenv("OPENROUTER_API_KEY"),
    openai_api_base="https://openrouter.ai/api/v1",
    default_headers={
        "HTTP-Referer": "http://localhost:3000",
        "X-Title": "jortan.dev-evaluation",
    },
)
judge_llm = LangchainLLMWrapper(judge_llm_langchain)

embeddings_model_langchain = HuggingFaceEmbeddings(
    model_name=config["JUDGE_EMBEDDING_MODEL_NAME"]
)
embeddings_model = LangchainEmbeddingsWrapper(embeddings_model_langchain)


faithfulness.llm = judge_llm
answer_relevancy.llm = judge_llm
context_recall.llm = judge_llm
context_precision.llm = judge_llm
faithfulness.embeddings = embeddings_model
answer_relevancy.embeddings = embeddings_model
context_recall.embeddings = embeddings_model
context_precision.embeddings = embeddings_model

# --- SCRIPT START ---

# Load the golden dataset for RAG evaluation
with open("scripts/golden_dataset_rag.json", "r") as f:
    golden_dataset = json.load(f)

# Get responses from the RAG system
data_samples = []
for item in golden_dataset:
    response = requests.post(
        "http://localhost:3000/api/chat/evaluate",
        json={"messages": [{"role": "user", "content": item["question"]}]},
    )
    response_json = response.json()
    data_samples.append(
        {
            "question": item["question"],
            "answer": response_json["answer"],
            "contexts": response_json["contexts"],
            "ground_truth": item["answer"],
            "ground_truth_contexts": item["contexts"],
        }
    )

# Create a dataset from the collected data
ds = Dataset.from_list(
    data_samples,
    features=Features(
        question=Value("string"),
        answer=Value("string"),
        contexts=Sequence(Value("string")),
        ground_truth=Value("string"),
        ground_truth_contexts=Sequence(Value("string")),
    ),
)

# Evaluate the dataset using Ragas
result = evaluate(
    ds,
    metrics=[
        context_precision,
        context_recall,
        faithfulness,
        answer_relevancy,
    ],
)

# Convert to DataFrame and save detailed results to CSV
evaluation_df = result.to_pandas()
evaluation_df.to_csv("scripts/evaluation_scores_rag.csv", index=False)
print("\n--- Detailed RAG evaluation scores saved to scripts/evaluation_scores_rag.csv ---")
print(result)


# Aggregate means for each metric
mean_scores = evaluation_df[
    ["context_precision", "context_recall", "faithfulness", "answer_relevancy"]
].mean()

print("\n--- Mean Evaluation Scores (RAG Questions Only) ---")
print(mean_scores)

thresholds = {
    "context_precision": 0.8,
    "context_recall": 0.8,
    "faithfulness": 0.8,
    "answer_relevancy": 0.8,
}

passed = True
print("\n--- Threshold Check ---")
for metric, threshold in thresholds.items():
    score = mean_scores[metric]
    if score < threshold:
        print(
            f"❌ FAILED: {metric} score {score:.2f} is below threshold {threshold:.2f}"
        )
        passed = False
    else:
        print(
            f"✅ PASSED: {metric} score {score:.2f} is at or above threshold {threshold:.2f}"
        )

if not passed:
    exit(1)