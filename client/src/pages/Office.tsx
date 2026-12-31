import { resolveApiBaseUrl } from '../lib/apiBase';
import { AppPageContainer } from '../components/layout/AppPageContainer';
import PageHeader from '../components/layout/PageHeader';

const sections = [
  ['clients', 'Client master'], ['letters', 'Engagement and representation letters'],
  ['other', 'Other letters'], ['certs', 'Certificates'], ['sets', 'Signed final sets'],
  ['word', 'Approved wording'], ['firm', 'Firm settings'],
];

export default function Office() {
  return <AppPageContainer>
    <PageHeader title="Office documents" />
    <p className="mb-5 text-sm text-muted-foreground">Use your AuditIQ sign-in. Add and update client identities in Clients.</p>
    <div className="grid gap-3 sm:grid-cols-2">
      {sections.map(([key, label]) => <a className="rounded-lg border bg-card p-5 font-medium hover:bg-muted" key={key}
        href={resolveApiBaseUrl() + '/office/app/#' + key}>{label}</a>)}
    </div>
  </AppPageContainer>;
}
