// The five questions SpaceMed can answer without any AI.
// The server and the page both read this file, so they always say the same thing.
(function (root) {
  const note = '\n⚠️ Not medical advice. Consult healthcare professionals.';

  const topics = {
    'headache': '• Rest in quiet, dark room\n• Stay hydrated (8-10 glasses water/day)\n• Apply cold compress to forehead\n• Consider OTC pain relief as directed',
    'dehydration': '• Symptoms: dry mouth, dizziness, dark urine\n• Drink water or electrolyte solutions\n• Rest in cool environment\n• Seek help if severe',
    'blood pressure': '• Normal: 120/80 mmHg or below\n• High: Above 130/80 mmHg\n• Monitor regularly\n• Lifestyle changes help',
    'fever': '• Mild: 99-100.4°F (37.2-38°C)\n• Moderate: 100.4-102°F (38-39°C)\n• High: Above 102°F needs attention\n• Stay hydrated and rest',
    'heart rate': '• Normal resting: 60-100 bpm\n• Athletes: Can be 40-60 bpm\n• Check pulse at wrist or neck\n• See doctor if irregular'
  };

  function topicName(question) {
    const q = String(question || '').toLowerCase();
    return Object.keys(topics).find((name) => q.includes(name)) || null;
  }

  function findTopic(question) {
    const name = topicName(question);
    return name ? topics[name] + note : null;
  }

  const api = { topics, note, topicName, findTopic };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SpaceMedTopics = api;
})(typeof window !== 'undefined' ? window : globalThis);
