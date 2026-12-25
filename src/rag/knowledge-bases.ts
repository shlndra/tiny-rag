import type { KnowledgeBase } from "./types";

export const KNOWLEDGE_BASES: KnowledgeBase[] = [
  {
    id: "rag_handbook",
    label: "AI & RAG Handbook",
    tagline: "Chunking, BM25, SVD embeddings, HNSW, RRF, MMR & evaluation",
    sampleQueries: [
      { text: "How does Reciprocal Rank Fusion combine BM25 and dense vectors?" },
      { text: "What tradeoffs control chunk size and overlap in RAG?" },
      { text: "Why does HNSW search faster than exact brute-force cosine similarity?" },
      { text: "How can MMR reduce redundant passages in retrieved context?" },
      { text: "What is the best recipe for sourdough chocolate cake?", offTopic: true },
    ],
    documents: [
      {
        id: "chunking",
        title: "Document Chunking Strategies",
        category: "Ingestion",
        content: `# Why Chunking Matters
Retrieval-Augmented Generation splits long source documents into smaller passages called chunks so embeddings stay semantically focused and fit inside the context window. Oversized chunks blend unrelated topics into one blurry vector, diluting cosine similarity scores. Tiny chunks preserve precision but lose surrounding definitions and pronoun references needed for grounded synthesis.

## Fixed, Sentence, and Recursive Splitting
Fixed-window chunking slices text every N words with a sliding overlap, which is predictable and fast but often cuts mid-sentence. Sentence-aware packing respects grammatical boundaries so claims remain complete inside each passage. Recursive Markdown-aware chunking splits on headings and paragraphs first, preserves section titles as metadata, and only falls back to sentence or word windows when a single section exceeds the budget.

## Choosing Overlap
A 15 to 20 percent overlap between adjacent chunks prevents facts sitting near a boundary from getting severed across two isolated records. Too much overlap inflates index memory and causes duplicate passages to dominate the top-K ranking unless diversity re-ranking such as MMR is enabled.`,
      },
      {
        id: "bm25",
        title: "Lexical Search with Okapi BM25",
        category: "Sparse Retrieval",
        content: `# BM25 Scoring Mechanics
Okapi BM25 is a probabilistic bag-of-words ranking function built on an inverted index. Unlike dense neural embeddings, BM25 excels at exact keyword matches, rare acronyms, error codes, product identifiers, and function names. Every matching term contributes an Inverse Document Frequency weight multiplied by a saturated term-frequency factor.

## Parameters k1 and b
The saturation parameter k1 (typically 1.2 to 2.0) controls diminishing returns when a query word repeats inside one passage. Repeating a keyword ten times scores higher than once, yet does not multiply relevance by ten. The length normalization parameter b (usually 0.75) penalizes sprawling chunks that accidentally contain query words solely because they are long.

## Inverse Document Frequency
Rare terms appearing in only a few chunks receive a high IDF score, whereas common filler words appearing across almost every document receive near-zero weight. Using the safe non-negative Lucene formula ln((N - df + 0.5) / (df + 0.5) + 1) prevents negative contributions on tiny corpora.`,
      },
      {
        id: "embeddings",
        title: "Dense Embeddings and LSA Subspaces",
        category: "Vector Space",
        content: `# Dense Semantic Vectors
Dense embeddings map variable-length text into fixed-size floating-point vectors so geometrically close passages share topical meaning. After L2 normalization, cosine similarity collapses to a fast dot product ranging from -1 to +1. Two sentences discussing latency and caching can sit close together even when they share fewer exact surface words.

## TF-IDF Plus Truncated SVD
When running fully client-side without external APIs, subword character n-grams combined with stemmed word frequencies form a rich sparse TF-IDF matrix. Applying randomized Truncated Singular Value Decomposition (also known as Latent Semantic Analysis) projects documents onto the dominant co-occurrence axes, creating compact dense vectors that generalize across morphological variants and related terms.

## Folding Unseen Queries
An incoming user query is tokenized through the exact same stemmer, n-gram extractor, and IDF weights, then multiplied by the learned right singular basis matrix V_k and L2-normalized. This guarantees queries and indexed chunks inhabit the identical metric space for similarity comparison and 2D PCA visualization.`,
      },
      {
        id: "hnsw",
        title: "Vector Indexing and HNSW Graphs",
        category: "Vector Index",
        content: `# Exact Search Versus Approximate Nearest Neighbors
Flat brute-force search computes exact cosine distance against every chunk vector, guaranteeing 100 percent recall at O(N) query cost. On tens of thousands or millions of vectors, scanning every row becomes the primary latency bottleneck. Approximate Nearest Neighbor (ANN) indexes trade a small recall margin for sub-linear lookup speed.

## How HNSW Navigates Layers
Hierarchical Navigable Small World (HNSW) organizes vectors into a multi-layer proximity graph inspired by skip lists. The sparse top layer holds long-range shortcut edges that leap rapidly across the embedding manifold. Search descends greedily layer by layer until reaching layer zero, where a bounded beam search of width efSearch collects the final nearest candidates.

## Tuning Recall and Speed
Increasing M raises maximum connections per node and improves graph connectivity at the cost of higher memory and build time. Raising efConstruction improves build quality, while raising efSearch widens the runtime beam to push recall@K closer to exact brute-force search while still performing far fewer distance evaluations.`,
      },
      {
        id: "fusion_mmr",
        title: "Hybrid Fusion (RRF) and MMR Re-Ranking",
        category: "Ranking",
        content: `# Why Hybrid Search Beats Single Retrievers
Sparse BM25 and dense vectors exhibit complementary blind spots. Dense embeddings capture conceptual paraphrases and topic overlap, yet sometimes miss exact serial numbers or obscure identifiers. Combining both retrievers in parallel surfaces passages supported by lexical precision and semantic proximity alike.

## Reciprocal Rank Fusion (RRF)
BM25 scores are unbounded while cosine similarities lie within [-1, 1], so adding raw scores directly lets one retriever dominate unpredictably. Reciprocal Rank Fusion sidesteps scale mismatch by converting lists into rank reciprocals: score(d) = Σ w_i / (k + rank_i(d)). A typical smoothing constant k = 60 rewards consensus documents appearing near the top of both lists without allowing rank 1 outliers to swamp rank 2 results.

## Maximal Marginal Relevance (MMR)
Even an accurate hybrid ranker can return three overlapping chunks saying nearly the same thing. Maximal Marginal Relevance greedily picks the next passage maximizing λ · Relevance(d) - (1 - λ) · max Similarity(d, selected). Lowering λ boosts topic coverage and diversity across distinct source documents.`,
      },
      {
        id: "grounding_eval",
        title: "Grounded Generation, Abstention, and Evaluation",
        category: "Verification",
        content: `# Grounded Synthesis and Citations
In RAG, the generation step should strictly anchor every factual claim to retrieved passages and expose numbered inline citations like [1] and [2]. Checking token overlap and embedding support between synthesized sentences and cited chunks quantifies groundedness and exposes unsupported hallucinations immediately.

## Abstention Guardrails
When a user asks an out-of-domain question absent from the knowledge base, forcing a top-K vector lookup still returns whichever chunks happen to be least distant. An abstention threshold checks whether maximum dense similarity and lexical coverage clear a minimum bar; below that bar, the system refuses to answer instead of fabricating plausible-sounding prose.

## Retrieval Evaluation Metrics
Offline benchmarks measure retrieval quality independently of phrasing style. Hit@K records whether at least one relevant document appears in the top K results. Mean Reciprocal Rank (MRR) rewards placing the first relevant hit as high as possible via 1 / rank. Recall@K measures the share of all relevant documents recovered, while NDCG@K grades full ranking order using logarithmic position discounting.`,
      },
    ],
    evalSuite: [
      {
        id: "q1",
        question: "How does Reciprocal Rank Fusion avoid score scale mismatches?",
        expectedDocIds: ["fusion_mmr"],
        expectedKeywords: ["reciprocal", "rank", "60"],
      },
      {
        id: "q2",
        question: "What do the BM25 parameters k1 and b control?",
        expectedDocIds: ["bm25"],
        expectedKeywords: ["saturation", "length", "normalization"],
      },
      {
        id: "q3",
        question: "Why use overlapping chunks when splitting long documents?",
        expectedDocIds: ["chunking"],
        expectedKeywords: ["boundary", "overlap", "adjacent"],
      },
      {
        id: "q4",
        question: "How does HNSW descend layers to beat brute-force search?",
        expectedDocIds: ["hnsw"],
        expectedKeywords: ["layer", "skip", "beam", "efsearch"],
      },
      {
        id: "q5",
        question: "How are unseen queries projected into an SVD embedding subspace?",
        expectedDocIds: ["embeddings"],
        expectedKeywords: ["svd", "idf", "normalized"],
      },
      {
        id: "q6",
        question: "What is the difference between MRR, Recall@K, and NDCG@K?",
        expectedDocIds: ["grounding_eval"],
        expectedKeywords: ["mrr", "recall", "ndcg"],
      },
      {
        id: "q7",
        question: "How do abstention guardrails stop out-of-domain hallucinations?",
        expectedDocIds: ["grounding_eval"],
        expectedKeywords: ["threshold", "refuses", "domain"],
      },
      {
        id: "q8",
        question: "How does MMR penalize duplicate passages using lambda?",
        expectedDocIds: ["fusion_mmr"],
        expectedKeywords: ["marginal", "diversity", "selected"],
      },
    ],
  },
  {
    id: "system_design",
    label: "System Design Notes",
    tagline: "Caching, consistent hashing, rate limits, queues & reliability",
    sampleQueries: [
      { text: "How does consistent hashing minimize key reshuffling when nodes change?" },
      { text: "What causes a cache stampede and how do you mitigate it?" },
      { text: "Compare token bucket versus sliding window rate limiting" },
      { text: "How do we diagnose p99 latency spikes in distributed services?" },
      { text: "Which running shoes are best for wet marathon trails?", offTopic: true },
    ],
    documents: [
      {
        id: "caching",
        title: "Caching Patterns and Failure Modes",
        category: "Performance",
        content: `# Cache-Aside and Write Strategies
In cache-aside reads, the application checks Redis or an in-memory map first and only queries the primary database on a miss, then populates the entry with a TTL. Write-through writes synchronously to both cache and database for stronger consistency, while write-behind buffers mutations asynchronously to absorb heavy write bursts at the risk of losing buffered updates on crash.

## Cache Stampede and Thundering Herd
When a hot cache key expires under high concurrency, hundreds of simultaneous requests miss together and slam the backing database. Request coalescing (singleflight locking) ensures only one worker recomputes the entry while peers await its result. Adding randomized jitter to TTL values prevents correlated expiration waves across keys populated at the same instant.`,
      },
      {
        id: "consistent_hashing",
        title: "Consistent Hashing and Sharding",
        category: "Data Partitioning",
        content: `# Why Modulo Hashing Breaks During Resizing
Naive modulo partitioning hash(key) mod N remaps nearly every key whenever a shard joins or leaves, causing massive cache misses and rebalancing storms. Consistent hashing maps both servers and keys onto a shared circular hash ring from 0 to 2^32 - 1; each key routes clockwise to the next available node.

## Virtual Nodes for Balance
Adding or removing a single physical node only reassigns roughly 1/N of the keyspace belonging to its immediate neighbor arc. Placing dozens of virtual nodes per physical server smooths uneven random spacing around the ring and lets larger machines carry proportionally more traffic by registering extra virtual tokens.`,
      },
      {
        id: "rate_limiting",
        title: "Rate Limiting Algorithms",
        category: "Traffic Control",
        content: `# Token Bucket and Leaky Bucket
A token bucket refills at a steady rate R up to capacity B, allowing controlled short bursts while capping long-term average throughput. Every incoming request consumes one token; when empty, the gateway returns HTTP 429 Too Many Requests. A leaky bucket queues work and drains at a strictly fixed cadence to protect fragile downstream databases from spikes.

## Sliding Window Log and Counter
Fixed-window counters permit double bursts across minute boundaries. Sliding window counters blend the previous window's count proportionally with the current window's count, delivering near-exact smoothing using only two integers per client key in distributed memory.`,
      },
      {
        id: "queues",
        title: "Message Queues and Idempotency",
        category: "Async Systems",
        content: `# Decoupling Producers and Consumers
Durable message queues absorb sudden load spikes and isolate slow side effects such as email sending, video transcoding, or webhook retries from synchronous user requests. Dead-letter queues quarantine poison messages after bounded exponential-backoff retries so one malformed payload never stalls an entire worker fleet.

## At-Least-Once Delivery and Idempotency Keys
Network timeouts make true exactly-once transport rare, so robust systems guarantee at-least-once delivery paired with idempotent consumers. Attaching a unique idempotency key to each logical action lets workers deduplicate retries safely inside a database unique constraint or transactional inbox table.`,
      },
      {
        id: "observability",
        title: "Tail Latency, Traces, and SLOs",
        category: "Reliability",
        content: `# Why Averages Hide Pain
Mean latency conceals severe outages experienced by power users and large tenants. Tracking p50, p95, and p99 tail latency reveals garbage-collection pauses, lock contention, and cold-start stalls. Because a single API response often fans out to ten parallel downstream services, the probability of hitting at least one slow p99 dependency compounds sharply.

## Distributed Tracing and Error Budgets
OpenTelemetry spans propagate a shared trace ID across gateways, workers, and SQL calls so engineers pinpoint the exact slow hop instead of guessing. Service Level Objectives convert availability and latency targets into monthly error budgets that govern whether teams ship new features or invest sprint capacity in reliability work.`,
      },
    ],
    evalSuite: [
      {
        id: "sd1",
        question: "How do virtual nodes improve balance on a consistent hash ring?",
        expectedDocIds: ["consistent_hashing"],
        expectedKeywords: ["virtual", "ring", "neighbor"],
      },
      {
        id: "sd2",
        question: "How does singleflight prevent a cache stampede?",
        expectedDocIds: ["caching"],
        expectedKeywords: ["stampede", "singleflight", "jitter"],
      },
      {
        id: "sd3",
        question: "Why use dead-letter queues and idempotency keys with workers?",
        expectedDocIds: ["queues"],
        expectedKeywords: ["dead-letter", "idempotency", "retries"],
      },
      {
        id: "sd4",
        question: "How does token bucket handle traffic bursts compared to leaky bucket?",
        expectedDocIds: ["rate_limiting"],
        expectedKeywords: ["bucket", "burst", "429"],
      },
      {
        id: "sd5",
        question: "Why does fan-out amplify p99 tail latency?",
        expectedDocIds: ["observability"],
        expectedKeywords: ["p99", "fan", "trace"],
      },
    ],
  },
  {
    id: "product_playbook",
    label: "Product Playbook",
    tagline: "Discovery interviews, activation, pricing, retention & launches",
    sampleQueries: [
      { text: "What questions uncover real behavior during customer discovery?" },
      { text: "How should teams measure retention cohorts instead of vanity signups?" },
      { text: "When should a SaaS team experiment with usage-based pricing?" },
      { text: "How do you run a trustworthy A/B experiment?" },
      { text: "What is the boiling point of liquid nitrogen in Kelvin?", offTopic: true },
    ],
    documents: [
      {
        id: "discovery",
        title: "Customer Discovery Interviews",
        category: "Research",
        content: `# Ask About Past Behavior, Not Hypotheticals
People politely praise hypothetical product concepts they never intend to buy. Instead of pitching mockups early, ask interviewees to walk through the last time they hit the problem, which tools or spreadsheets they stitched together, and how much time or money the workaround cost. Concrete past effort predicts real willingness to switch.

## Avoiding Leading Questions
Avoid phrases like "Wouldn't it be nice if..." that manufacture false enthusiasm. Listen silently for frustration, manual handoffs, and repeated workarounds. Record exact customer phrases verbatim so onboarding copy and landing headlines echo natural buyer language.`,
      },
      {
        id: "activation",
        title: "Activation and Time to Value",
        category: "Onboarding",
        content: `# Finding the Aha Moment
Activation occurs when a new user experiences core product value fast enough to return independently. Measure Time to Value in minutes or steps rather than total tour slides completed. Eliminate premature setup forms, optional profile fields, and empty-state dead ends by offering realistic sample data or one-click templates.

## Progressive Disclosure
Expose advanced controls only after users complete their first successful workflow. A clean initial action produces higher completion rates than presenting twenty configuration knobs before the visitor sees their first tangible result.`,
      },
      {
        id: "retention",
        title: "Retention Cohorts and Engagement",
        category: "Metrics",
        content: `# Cohorts Beat Cumulative Totals
Cumulative signup charts always climb upward even when a product leaks every new customer within a week. Weekly and monthly retention cohorts reveal whether groups stick around long enough to flatten into a stable horizontal plateau. A flattening curve signals real product-market fit; a curve diving toward zero demands fixing core value before buying acquisition ads.

## North Star Alignment
Pair one value-delivery North Star metric with a guardrail metric such as churn, support tickets, or error rate so teams cannot game short-term engagement by spamming notifications or degrading quality.`,
      },
      {
        id: "pricing",
        title: "Pricing and Packaging Models",
        category: "Monetization",
        content: `# Value Metrics and Tiers
Strong pricing scales smoothly with the outcome customers value—such as seats, processed documents, API calls, or active workspaces. Three clear tiers typically simplify buyer decisions: a low-friction starter tier, a recommended core tier anchoring value, and a custom enterprise tier capturing compliance and SLA requirements.

## Usage-Based Versus Flat Subscriptions
Flat subscriptions maximize budget predictability for buyers and simplify revenue forecasting. Usage-based pricing lowers entry barriers for spiky or experimental workloads and captures expansion naturally as successful customers scale consumption, though clear spend alerts prevent bill shock.`,
      },
      {
        id: "experiments",
        title: "A/B Testing and Launch Loops",
        category: "Growth",
        content: `# Pre-Commit Sample Size and Primary Metric
Peeking at conversion results every morning and stopping early inflates false positives dramatically. Define one primary decision metric, minimum detectable effect, and target runtime before turning on traffic splitting. Always monitor guardrail metrics like page speed and refund rate alongside headline conversion gains.

## Iterative Ship-and-Learn Launches
Treat launches as repeatable learning events rather than one-shot spectacles. Ship a focused beta to ten design partners, instrument drop-offs, refine onboarding clarity, and follow up with public release notes demonstrating real outcomes with live demos.`,
      },
    ],
    evalSuite: [
      {
        id: "pp1",
        question: "Why avoid hypothetical questions in discovery interviews?",
        expectedDocIds: ["discovery"],
        expectedKeywords: ["past", "workaround", "hypothetical"],
      },
      {
        id: "pp2",
        question: "How do sample data and progressive disclosure improve activation?",
        expectedDocIds: ["activation"],
        expectedKeywords: ["time to value", "progressive", "sample"],
      },
      {
        id: "pp3",
        question: "Why are retention cohorts better than cumulative signup charts?",
        expectedDocIds: ["retention"],
        expectedKeywords: ["cohort", "plateau", "cumulative"],
      },
      {
        id: "pp4",
        question: "What are the tradeoffs between flat subscriptions and usage-based pricing?",
        expectedDocIds: ["pricing"],
        expectedKeywords: ["usage-based", "predictability", "expansion"],
      },
      {
        id: "pp5",
        question: "Why does peeking early ruin an A/B test?",
        expectedDocIds: ["experiments"],
        expectedKeywords: ["false positives", "sample size", "peeking"],
      },
    ],
  },
];
