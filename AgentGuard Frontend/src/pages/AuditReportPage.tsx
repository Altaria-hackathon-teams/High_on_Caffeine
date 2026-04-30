import React, { useState } from 'react';
import type { AuditReport } from '../types';
import { Button, Card, SeverityBadge } from '../components/UI';

interface AuditReportPageProps {
  report: AuditReport;
  onPassed: () => void;
}

export const AuditReportPage: React.FC<AuditReportPageProps> = ({ report, onPassed }) => {
  const [expandedVulnerability, setExpandedVulnerability] = useState<string | null>(null);

  const handleProceed = () => {
    if (report.passed) {
      onPassed();
    }
  };

  if (!report.passed) {
    return (
      <div className="min-h-screen bg-bg-primary px-4 py-12">
        <div className="max-w-4xl mx-auto">
          {/* Fail banner */}
          <div className="mb-8 bg-accent-fail/10 border border-accent-fail/30 rounded p-6 animate-glow-red">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-3 h-3 rounded-full bg-accent-fail animate-pulse" />
              <h1 className="text-3xl font-heading font-bold text-accent-fail">AUDIT FAILED</h1>
            </div>
            <p className="text-text-muted">
              {report.vulnerabilities.length} vulnerabilities detected in contract
            </p>
          </div>

          {/* Vulnerabilities list */}
          <div className="space-y-4">
            {report.vulnerabilities.map((vuln) => (
              <Card
                key={vuln.id}
                className="cursor-pointer hover:border-accent-fail/50 transition-colors"
                hover
              >
                <div
                  onClick={() =>
                    setExpandedVulnerability(
                      expandedVulnerability === vuln.id ? null : vuln.id
                    )
                  }
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <SeverityBadge severity={vuln.severity} />
                        <h3 className="text-lg font-mono text-text-primary">{vuln.name}</h3>
                      </div>
                      <p className="text-sm text-text-muted">{vuln.description}</p>
                      {vuln.location && (
                        <p className="text-xs text-accent-neutral mt-2 font-mono">
                          {vuln.location}
                        </p>
                      )}
                    </div>
                    <div className="text-2xl text-text-muted flex-shrink-0">
                      {expandedVulnerability === vuln.id ? '−' : '+'}
                    </div>
                  </div>

                  {/* Exploit story */}
                  {expandedVulnerability === vuln.id && (
                    <div className="mt-4 pt-4 border-t border-border-default">
                      <h4 className="text-xs font-heading font-bold text-accent-warning mb-2 uppercase">
                        Exploit Story
                      </h4>
                      <div className="bg-bg-primary/50 rounded p-3 border border-border-default">
                        <p className="text-sm text-text-primary leading-relaxed">
                          {vuln.exploitStory}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </Card>
            ))}
          </div>

          {/* Action */}
          <div className="mt-8 text-center">
            <Button size="lg">FIX ISSUES AND RE-SCAN</Button>
          </div>
        </div>
      </div>
    );
  }

  // Passed state
  return (
    <div className="min-h-screen bg-bg-primary px-4 py-12">
      <div className="max-w-4xl mx-auto">
        {/* Pass banner */}
        <div className="mb-8 bg-accent-safe/10 border border-accent-safe/30 rounded p-6 animate-glow-green">
          <div className="flex items-center gap-3">
            <div className="w-3 h-3 rounded-full bg-accent-safe animate-pulse" />
            <h1 className="text-3xl font-heading font-bold text-accent-safe">AUDIT PASSED</h1>
          </div>
        </div>

        {/* Certificate */}
        <Card className="mb-8 border-accent-safe/30 animate-glow-green">
          <div className="text-center space-y-4">
            <div className="text-4xl mb-4">🛡️</div>
            <h2 className="text-2xl font-heading font-bold text-accent-safe">
              SECURITY CERTIFICATE ISSUED
            </h2>

            <div className="bg-bg-primary/50 rounded p-4 mt-4 space-y-2">
              <div className="flex justify-between items-center">
                <span className="data-label">CERTIFICATE ID</span>
                <span className="data-value cursor-pointer hover:text-accent-safe">
                  {report.certificateId}
                </span>
              </div>
              <div className="border-t border-border-default pt-2 flex justify-between items-center">
                <span className="data-label">TIMESTAMP</span>
                <span className="data-value">
                  {report.timestamp.toLocaleString()}
                </span>
              </div>
              <div className="border-t border-border-default pt-2">
                <span className="data-label block mb-2">TOOLS USED</span>
                <div className="flex flex-wrap gap-2">
                  {report.tools.map((tool) => (
                    <span
                      key={tool}
                      className="px-2 py-1 text-xs bg-accent-neutral/10 text-accent-neutral border border-accent-neutral/30 rounded"
                    >
                      {tool}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-border-default mt-4">
              <span className="inline-flex items-center gap-2 text-accent-safe font-mono text-sm">
                <span>✓</span>
                RECORDED ON-CHAIN
              </span>
            </div>
          </div>
        </Card>

        {/* Proceed button */}
        <div className="text-center">
          <Button onClick={handleProceed} size="lg">
            PROCEED TO CONSTITUTION
          </Button>
        </div>
      </div>
    </div>
  );
};
