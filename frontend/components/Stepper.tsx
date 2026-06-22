interface StepperProps {
  steps: { label: string; id: string }[];
  currentStep: string;
}

export function Stepper({ steps, currentStep }: StepperProps) {
  const currentIndex = Math.max(0, steps.findIndex((step) => step.id === currentStep));

  return (
    <ol className="mx-auto flex w-full max-w-[1080px] items-center justify-between gap-2 text-[13px] sm:text-[14px]">
      {steps.map((step, index) => {
        const completed = index < currentIndex;
        const active = index === currentIndex;
        const inactive = index > currentIndex;

        return (
          <li key={step.id} className="flex flex-1 items-center gap-3 last:flex-none">
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-[13px] font-medium transition ${
                completed
                  ? 'border-[#A7D02B] bg-[#A7D02B] text-white'
                  : active
                    ? 'border-[#1C5CEE] bg-[#1C5CEE] text-white'
                    : 'border-[#435064] bg-transparent text-[#5E6879]'
              }`}
              aria-current={active ? 'step' : undefined}
            >
              {completed ? '✓' : index + 1}
            </span>
            <span className={active ? 'whitespace-nowrap font-medium text-white' : inactive ? 'whitespace-nowrap text-[#5E6879]' : 'whitespace-nowrap text-[#5E6879]'}>
              {step.label}
            </span>
            {index < steps.length - 1 && (
              <span className={`h-px min-w-[56px] flex-1 ${index < currentIndex ? 'bg-[#1C5CEE]' : 'bg-[#6D7685]/55'}`} />
            )}
          </li>
        );
      })}
    </ol>
  );
}
