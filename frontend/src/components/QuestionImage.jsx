import { useState } from 'react';

/** Picture from somebody's link. When it does not load, it goes away and the question stays. */
export function QuestionImage({ url }) {
  const [broken, setBroken] = useState(null);
  if (!url || broken === url) return null;
  return <img className="question-image" src={url} alt="" referrerPolicy="no-referrer" onError={() => setBroken(url)} />;
}
