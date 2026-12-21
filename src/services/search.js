export async function searchWeb(query, apiKey) {
  if (!apiKey) return [];

  const response = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    signal: AbortSignal.timeout(15_000),
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      api_key: apiKey,
      query,
      search_depth: 'advanced',
      max_results: 6,
      include_answer: false,
      include_raw_content: false
    })
  });

  if (!response.ok) throw new Error(`Поиск недоступен: ${response.status}`);
  const data = await response.json();
  return (data.results || []).map((item) => ({
    title: item.title,
    url: item.url,
    content: item.content,
    score: item.score
  }));
}
