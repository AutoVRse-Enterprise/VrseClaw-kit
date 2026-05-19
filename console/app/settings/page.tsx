import SettingsForm from '@/components/settings-form';

export default function SettingsPage() {
  return (
    <div className="max-w-2xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-100">Settings</h1>
        <p className="text-slate-400 text-sm mt-1">
          Configure VRseClaw. Changes are written to{' '}
          <code className="text-slate-300 bg-slate-800 px-1 py-0.5 rounded text-xs">.env.local</code>{' '}
          and take effect after restarting the dev server.
        </p>
      </div>
      <SettingsForm />
    </div>
  );
}
