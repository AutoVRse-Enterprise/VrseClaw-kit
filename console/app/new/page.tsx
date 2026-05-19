import BuildWizard from '@/components/build-wizard';

export default function NewBuildPage() {
  return (
    <div className="px-8 py-10 min-h-screen relative">

      {/* Background accent blobs */}
      <div className="fixed top-1/4 right-0 w-[500px] h-[500px] bg-primary/5 blur-[120px] rounded-full pointer-events-none -z-0" />
      <div className="fixed bottom-0 left-64 w-[300px] h-[300px] bg-tertiary/5 blur-[100px] rounded-full pointer-events-none -z-0" />

      <div className="relative z-10 max-w-5xl mx-auto">
        {/* Page header */}
        <header className="mb-10 text-center">
          <p className="font-label text-xs text-primary tracking-[0.3em] uppercase mb-3">
            System / Build / Wizard
          </p>
          <h1 className="text-4xl md:text-5xl font-extrabold font-headline tracking-tighter text-white mb-4">
            New Module Build
          </h1>
          <p className="text-on-surface-variant max-w-xl mx-auto text-sm leading-relaxed">
            Upload your storyboard, scan the scene, reference objects, and launch the build pipeline.
          </p>
        </header>

        {/* Wizard */}
        <BuildWizard />
      </div>
    </div>
  );
}
