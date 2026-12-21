const retractedWork = {
  DOI: '10.1177/1758835920922055',
  title: ['Example study that was later retracted'],
  'container-title': ['Therapeutic Advances in Medical Oncology'],
  publisher: 'SAGE Publications',
  published: { 'date-parts': [[2020, 1]] },
  'is-referenced-by-count': 40,
  'reference-count': 2,
  URL: 'https://doi.org/10.1177/1758835920922055',
  'updated-by': [
    {
      DOI: '10.1177/17588359231172420',
      type: 'retraction',
      label: 'Retraction',
      source: 'retraction-watch',
      updated: { 'date-time': '2023-04-22T00:00:00Z' },
      'record-id': '44124'
    },
    {
      DOI: '10.1177/17588359231172420',
      type: 'retraction',
      label: 'Retraction',
      source: 'publisher',
      updated: { 'date-time': '2023-04-22T00:00:00Z' }
    },
    {
      DOI: '10.1177/17588359231172420',
      type: 'retraction',
      label: 'Retraction',
      source: 'publisher',
      updated: { 'date-time': '2023-04-22T00:00:00Z' }
    }
  ],
  reference: [
    { key: 'r1', DOI: '10.1000/CITED.ONE', 'article-title': 'Cited paper one', year: '2015' },
    { key: 'r2', DOI: '10.1000/cited.two', 'journal-title': 'Some Journal', year: '2016' },
    { key: 'r3', unstructured: 'A reference without a DOI' }
  ]
};

const referenceNotices = {
  items: [
    {
      DOI: '10.1000/notice.one',
      'update-to': [{ DOI: '10.1000/CITED.ONE', type: 'retraction', source: 'publisher' }]
    }
  ]
};

const trendsMessage = {
  'total-results': 81614,
  facets: {
    'publisher-name': {
      values: { 'Elsevier BV': 20587, Wiley: 16768, IEEE: 12184 }
    },
    published: {
      values: { 1998: 61, 2023: 15590, 2024: 9710, 2021: 7444 }
    }
  }
};

const searchMessage = {
  items: [
    {
      DOI: '10.1126/SCIENCE.ZA6MBJU',
      title: ['Whistleblowers flagged 300 scientific papers for retraction'],
      'container-title': ['AAAS Articles DO Group'],
      publisher: 'AAAS',
      published: { 'date-parts': [[2024, 1, 23]] }
    }
  ]
};

module.exports = { retractedWork, referenceNotices, trendsMessage, searchMessage };
