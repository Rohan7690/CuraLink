import axios from 'axios';
import { XMLParser } from 'fast-xml-parser';

export interface PubMedResult {
  title: string;
  abstract: string;
  authors: string;
  year: string;
  url: string;
  source: 'PubMed';
  platform: 'PubMed';
  supportingSnippet: string;
}

export const fetchPubMed = async (query: string, limit: number = 10): Promise<PubMedResult[]> => {
  try {
    // Step 1: Search for IDs (already handled deep search in retrievalService)
    // SANITIZE: Remove '+' which causes 500 errors in some NCBI environments
    const sanitizedQuery = query.replace(/\+/g, ' ').replace(/\s+/g, ' ').trim();

    const searchResponse = await axios.get('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi', {
      params: {
        db: 'pubmed',
        term: sanitizedQuery,
        retmax: limit,
        sort: 'pub date',
        retmode: 'json'
      }
    });

    const ids = searchResponse.data?.esearchresult?.idlist || [];
    if (ids.length === 0) return [];

    // Step 2: Fetch full details using efetch (returns XML)
    const fetchResponse = await axios.get('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi', {
      params: {
        db: 'pubmed',
        id: ids.join(','),
        retmode: 'xml'
      }
    });

    const parser = new XMLParser({
      ignoreAttributes: false,
      parseAttributeValue: true
    });
    const jsonObj = parser.parse(fetchResponse.data);
    const articles = jsonObj.PubmedArticleSet?.PubmedArticle || [];
    
    // Normalize to array if single result
    const articleList = Array.isArray(articles) ? articles : [articles];

    return articleList.map((article: any) => {
      const mc = article.MedlineCitation?.Article || {};
      const title = mc.ArticleTitle || 'Unknown Title';
      
      // Handle complex abstract structure
      const abstractObj = mc.Abstract?.AbstractText;
      let abstract = 'No abstract available.';
      if (Array.isArray(abstractObj)) {
        abstract = abstractObj.map((a: any) => a['#text'] || a).join(' ');
      } else if (typeof abstractObj === 'object') {
        abstract = abstractObj['#text'] || JSON.stringify(abstractObj);
      } else if (abstractObj) {
        abstract = abstractObj;
      }

      // Handle Authors
      const authorList = mc.AuthorList?.Author || [];
      const authors = Array.isArray(authorList) 
        ? authorList.map((a: any) => `${a.LastName} ${a.Initials}`).join(', ')
        : `${authorList.LastName} ${authorList.Initials}`;

      // Date
      const pubDate = mc.Journal?.JournalIssue?.PubDate || {};
      const year = pubDate.Year || 'Unknown';
      const id = article.MedlineCitation?.PMID?.['#text'] || article.MedlineCitation?.PMID || '';

      return {
        title: typeof title === 'string' ? title : JSON.stringify(title),
        abstract: (typeof abstract === 'string' ? abstract : 'Abstract available in source.').substring(0, 800),
        authors: authors || 'Unknown Authors',
        year: year.toString(),
        url: `https://pubmed.ncbi.nlm.nih.gov/${id}/`,
        source: 'PubMed',
        platform: 'PubMed',
        supportingSnippet: (typeof abstract === 'string' ? abstract : 'Abstract available in source.').substring(0, 220)
      };
    });
  } catch (error) {
    console.error('Error fetching from PubMed:', error);
    return [];
  }
};
