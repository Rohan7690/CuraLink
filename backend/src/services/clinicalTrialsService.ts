import axios from 'axios';

export interface TrialResult {
  title: string;
  recruitingStatus: string;
  eligibility: string;
  location: string;
  contact: string;
  url: string;
  source: 'ClinicalTrials.gov';
  platform: 'ClinicalTrials.gov';
  supportingSnippet: string;
}

export const fetchClinicalTrials = async (disease: string, limit: number = 10): Promise<TrialResult[]> => {
  try {
    const response = await axios.get('https://clinicaltrials.gov/api/v2/studies', {
      params: {
        'query.cond': disease,
        'filter.overallStatus': 'RECRUITING',
        'pageSize': limit,
        'format': 'json'
      }
    });

    const studies = response.data?.studies || [];
    return studies.map((study: any) => {
      const protocolSection = study.protocolSection || {};
      const idModule = protocolSection.identificationModule || {};
      const statusModule = protocolSection.statusModule || {};
      const eligibilityModule = protocolSection.eligibilityModule || {};
      const contactsLocationsModule = protocolSection.contactsLocationsModule || {};
      
      const nctId = idModule.nctId;
      const title = idModule.briefTitle || 'Unknown Title';
      const recruitingStatus = statusModule.overallStatus || 'Unknown';
      const eligibility = eligibilityModule.eligibilityCriteria || 'Not provided';
      const locations = contactsLocationsModule.locations || [];
      const location = locations.length > 0 && locations[0].city ? `${locations[0].city}, ${locations[0].country}` : 'Not provided';

      // Added Contact Info (Mandatory Requirement)
      const centralContacts = contactsLocationsModule.centralContacts || [];
      const contact = centralContacts.length > 0 
        ? `${centralContacts[0].name} (${centralContacts[0].email || 'No email'}, ${centralContacts[0].phone || 'No phone'})`
        : 'Contact information not available';

      return {
        title,
        recruitingStatus,
        eligibility: eligibility.substring(0, 300) + '...', // truncate
        location,
        contact,
        url: nctId ? `https://clinicaltrials.gov/study/${nctId}` : '',
        source: 'ClinicalTrials.gov',
        platform: 'ClinicalTrials.gov',
        supportingSnippet: `${recruitingStatus}. Location: ${location}. Eligibility: ${eligibility.substring(0, 160)}...`
      };
    });
  } catch (error) {
    console.error('Error fetching from ClinicalTrials.gov:', error);
    return [];
  }
};
