from dotenv import load_dotenv
import psycopg2
import requests
import glob
import os
import json
import re

config = json.load(open("config.json"))

load_dotenv(".env.local")


def embed_documents(texts):
    response = requests.post(
        "https://openrouter.ai/api/v1/embeddings",
        headers={"Authorization": f"Bearer {os.environ['OPENROUTER_API_KEY']}"},
        json={"model": config["EMBEDDING_MODEL_NAME"], "input": texts},
    )
    response.raise_for_status()
    data = response.json()["data"]
    return [item["embedding"] for item in sorted(data, key=lambda item: item["index"])]

# --- Semantic Chunking and Processing ---

all_texts = []
all_metadata = []

# Iterate over all markdown files in the source directory
for md_path in glob.glob(f"{config['SOURCE_DIR']}/*.md"):
    with open(md_path, "r", encoding="utf-8") as f:
        content = f.read()

        # Extract the frontmatter (metadata) and the main markdown body
        parts = content.split('---', 2)
        if len(parts) < 3:
            continue # Skip files that don't have a valid frontmatter

        frontmatter_str, markdown_body = parts[1], parts[2]

        # Extract the project title from the frontmatter
        title_match = re.search(r'title:\s*(.*)', frontmatter_str)
        category_match = re.search(r'category:\s*(.*)', frontmatter_str)
        skills_match = re.search(r'skills:\s*\[(.*?)\]', frontmatter_str)

        project_title = title_match.group(1).strip() if title_match else "Unknown Project"
        category = category_match.group(1).strip() if category_match else "Uncategorized"
        skills = skills_match.group(1).strip() if skills_match else ""

        # Create the metadata header to prepend to each chunk
        metadata_header = f"Project: {project_title}\nCategory: {category}\nSkills: {skills}"

        # Split the markdown body by '###' headings
        # The first element will be the overview before the first '###'
        sections = re.split(r'\n###\s+', markdown_body)

        # The first section is the 'Overview', which doesn't start with '###'
        overview_section = sections[0].strip()
        # Remove the image link for cleaner chunking
        overview_section = re.sub(r'!\[.*\]\(.*\)', '', overview_section).strip()
        if overview_section:
            # Add the project title to the chunk for context
            chunk_text = f"{metadata_header}\n\nOverview:\n{overview_section}"
            all_texts.append(chunk_text)
            all_metadata.append({"source": md_path, "project_title": project_title})

        # Process the rest of the sections that start with a heading
        for section in sections[1:]:
            section_content = section.strip()

            # The heading is the first line of the section
            heading = section_content.split('\n', 1)[0]

            # Create a chunk with the project title and section heading for full context
            chunk_text = f"{metadata_header}\n\nSection: {heading}\n\n{section_content}"
            all_texts.append(chunk_text)
            all_metadata.append({"source": md_path, "project_title": project_title})

# --- Embed and upload the semantically chunked documents to Neon ---

embeddings = embed_documents(all_texts)

conn = psycopg2.connect(os.environ["DATABASE_URL"])
try:
    with conn.cursor() as cur:
        cur.execute(f"TRUNCATE TABLE {config['TABLE_NAME']}")
        for text, metadata, embedding in zip(all_texts, all_metadata, embeddings):
            embedding_literal = "[" + ",".join(str(x) for x in embedding) + "]"
            cur.execute(
                f"""
                INSERT INTO {config['TABLE_NAME']} (page_content, project_title, source, embedding)
                VALUES (%s, %s, %s, %s::vector)
                """,
                (text, metadata["project_title"], metadata["source"], embedding_literal),
            )
    conn.commit()
finally:
    conn.close()

print(f"Successfully uploaded {len(all_texts)} semantic chunks to Neon.")
