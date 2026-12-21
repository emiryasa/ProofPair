"use client";

import type { StudentRequestStep } from "../models";

interface StepperProps {
  currentStep: StudentRequestStep;
}

const steps: {
  id: StudentRequestStep;
  label: string;
}[] = [
  { id: "recruiter-check", label: "Recruiter check" },
  { id: "privacy-firewall", label: "Privacy firewall" },
  { id: "consent", label: "Consent" },
  { id: "done", label: "Complete" },
];

export default function Stepper({ currentStep }: StepperProps) {
  const currentIndex = steps.findIndex(
    (step) => step.id === currentStep
  );

  return (
    <nav
      aria-label="Verification request progress"
      className="student-stepper"
    >
      {steps.map((step, index) => {
        const completed = index < currentIndex;
        const active = index === currentIndex;

        return (
          <div
            key={step.id}
            className={[
              "student-stepper-item",
              completed ? "completed" : "",
              active ? "active" : "",
            ]
              .filter(Boolean)
              .join(" ")}
            aria-current={active ? "step" : undefined}
          >
            <span className="student-stepper-number">
              {completed ? "✓" : index + 1}
            </span>

            <span className="student-stepper-label">
              {step.label}
            </span>

            {index < steps.length - 1 && (
              <span
                className="student-stepper-connector"
                aria-hidden="true"
              />
            )}
          </div>
        );
      })}
    </nav>
  );
}
