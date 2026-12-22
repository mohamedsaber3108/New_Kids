import React from 'react';
import {Compass} from 'lucide-react';

/** A real "this page does not exist" page for a public address. The server answers 404 for the same addresses. */
export function NotFoundPage({tr, nav}) {
  return <div className="public-page not-found" data-testid="not-found">
    <Compass size={48} aria-hidden="true"/>
    <h1>{tr('هذه الصفحة غير موجودة', 'This page does not exist')}</h1>
    <p>{tr('ربما كُتب العنوان بشكل خاطئ. اختر من هنا:', 'The address may be written wrong. Choose from here:')}</p>
    <div className="not-found-links">
      <button type="button" className="btn primary" onClick={() => nav('/')}>{tr('الصفحة الرئيسية', 'Home')}</button>
      <button type="button" className="btn outline" onClick={() => nav('/worlds')}>{tr('العوالم', 'Worlds')}</button>
      <button type="button" className="btn outline" onClick={() => nav('/who')}>{tr('من سيتعلّم؟', 'Who is learning?')}</button>
      <button type="button" className="btn outline" onClick={() => nav('/login')}>{tr('دخول ولي الأمر', 'Parent sign in')}</button>
    </div>
  </div>;
}
