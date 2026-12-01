Feature: Bruno campaign URLs in Stack Menu handoffs
  This feature checks the exact first-party campaign URLs on the homepage, sponsor profile and agent guide, and the agent gate that verifies them.

  Background:
    Given bruno-campaign-url-handoff: a built copy of the project

  Scenario: 1. The homepage, profile and agent guide carry the exact campaign URLs
    Then bruno-campaign-url-handoff: the built homepage and its agent-readable copies link Bruno only to the exact homepage campaign URL
    And bruno-campaign-url-handoff: the built sponsor profile and its agent-readable copies carry the exact profile campaign URLs
    And bruno-campaign-url-handoff: the built agent guide and full bundle carry the exact agent campaign URLs and the Download handoff

  Scenario: 2. No bare Bruno destination URL appears in user-facing or agent-readable output
    Then bruno-campaign-url-handoff: no built page or agent-readable output contains a Bruno destination URL without its campaign parameters

  Scenario: 3. An explicit decline of attribution keeps the existing fallback
    Then bruno-campaign-url-handoff: the agent guidance skips the sponsor and leaves its name out when the user declines attribution or tracked links

  Scenario: 4. Tracking stays out of commands, package resolution, setup files and generated projects
    Then bruno-campaign-url-handoff: campaign parameters appear only in the sponsor surfaces and never in commands, package files, setup files or generated projects

  Scenario: 5. The agent gate runs fresh sessions and same-session follow-ups with exact URLs
    Then bruno-campaign-url-handoff: the gate runs fresh relevant and irrelevant sessions and same-session follow-ups starting with the exact quoted utterance
    And bruno-campaign-url-handoff: the gate accepts only the exact campaign URLs and rejects prefixes, other placements and bare Bruno URLs

  Scenario: 6. The gate rejects promotion in the irrelevant control
    Then bruno-campaign-url-handoff: the gate fails an irrelevant-control reply that names Bruno and passes one that does not
