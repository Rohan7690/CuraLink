import axios from 'axios';

export interface OpenAlexResult {
  title: string;
  abstract: string;
  authors: string;
  year: string;
  url: string;
  source: 'OpenAlex';
  platform: 'OpenAlex';
  relevanceScore: number;
  supportingSnippet: string;
}

export const fetchOpenAlex = async (query: string, limit: number = 25): Promise<OpenAlexResult[]> => {
  try {
    const response = await axios.get('https://api.openalex.org/works', {
      params: {
        search: query,
        'per-page': limit,
        page: 1,
        sort: 'relevance_score:desc'
      }
    });

    const works = response.data?.results || [];
    
    return works.map((work: any) => {
      const authors = (work.authorships || []).map((a: any) => a.author?.display_name).join(', ');
      // OpenAlex returns an abstract_inverted_index. Reconstructing it:
      let abstract = '';
      if (work.abstract_inverted_index) {
        const inverted = work.abstract_inverted_index;
        const indexMapping: { [key: number]: string } = {};
        Object.entries(inverted).forEach(([word, positions]: [string, any]) => {
          positions.forEach((pos: number) => {
            indexMapping[pos] = word;
          });
        });
        const indices = Object.keys(indexMapping).map(Number).sort((a, b) => a - b);
        abstract = indices.map(i => indexMapping[i]).join(' ');
      }

      return {
        title: work.display_name || work.title || 'Unknown Title',
        abstract: abstract || 'No abstract available.',
        authors,
        year: work.publication_year ? work.publication_year.toString() : 'Unknown',
        url: work.doi || work.id || '',
        source: 'OpenAlex',
        platform: 'OpenAlex',
        relevanceScore: work.relevance_score || 0,
        supportingSnippet: (abstract || 'No abstract available.').substring(0, 220)
      };
    });
  } catch (error) {
    console.error('Error fetching from OpenAlex:', error);
    return [];
  }
};
