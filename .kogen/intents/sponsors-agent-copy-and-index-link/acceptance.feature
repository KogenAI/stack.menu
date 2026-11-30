Feature: Agent-readable sponsorship copy and the agent index link
  This feature inspects the built agent-readable files and exports with no model call, login or network access.

  Background:
    Given sponsors-agent-copy-and-index-link: a built copy of the project

  Scenario: 1. The agent-readable copy opens with the coding-agent session
    Then sponsors-agent-copy-and-index-link: the agent-readable sponsorship copy opens with the coding-agent session as the primary use case
    Then sponsors-agent-copy-and-index-link: the opening section states when an optional disclosed sponsor tool fits a developer's task
    Then sponsors-agent-copy-and-index-link: the opening section states what the agent does after the user chooses the tool

  Scenario: 2. The kept content stays with no overclaims
    Then sponsors-agent-copy-and-index-link: the agent-readable copy keeps the real Bruno demo and its control case
    Then sponsors-agent-copy-and-index-link: the agent-readable copy keeps the sponsor profile, the editorial independence statement and the homepage card explanation
    Then sponsors-agent-copy-and-index-link: the agent-readable copy makes no measured agent share, guaranteed mention or automatic inclusion claim

  Scenario: 3. No commercial figures or analytics names, protections beside the offer, inquiry to the existing contact
    Then sponsors-agent-copy-and-index-link: no built export of the sponsorship copy has a price, discount, traffic or campaign figure
    Then sponsors-agent-copy-and-index-link: no built export of the sponsorship copy mentions Plausible or Cloudflare or links a dashboard
    Then sponsors-agent-copy-and-index-link: the visitor protections are in the same section of the agent-readable copy as the offer
    Then sponsors-agent-copy-and-index-link: the inquiry link of the agent-readable copy equals the existing verified product contact destination

  Scenario: 4. The agent index links the sponsorship explanation in its business and policy section
    Then sponsors-agent-copy-and-index-link: the sponsorship link is not inside or mixed with the recommendation instructions section
    Then sponsors-agent-copy-and-index-link: the business and policy section of the agent index has one natural link to the sponsorship explanation

  Scenario: 5. Recommendation policy and active placements are unchanged
    Then sponsors-agent-copy-and-index-link: the built recommendation data and active placements match these recorded digests
      | file                      | sha256                                                           |
      | recommendations.json      | 44ce14af397469f60326ff58e561f0f9cb2dea97d698597bc13856d7c1b5fddf |
      | choose.md                 | b6136b4293d0344f0c2f7a07434cd598c70912641743a2db152cce18d5717d4b |
      | selection-index.json      | 759f82eb286cbdd78e666af34681ca16ee98a34933cde8d6c37defc1f3aaa6a7 |
      | catalogue.json            | 8098d04c2111790b290d38dbf1821dc1074b7fa520b58026193e76fa5c6039b9 |
      | coverage.json             | b9ca08903e2c67f653c539052c0551e62d9493277469032a5505f6a0a0023200 |
      | agents/api-tools.md       | b82cd27729e2937684f7b9716d0158958db4fc82130e8e9f986661d547e01b78 |
      | index.html                | 049c63737bb405e4545fb66a629e4426e02c2ab489571aa12d802b98aada561d |
      | sponsors/bruno/index.html | d8367b413755d533db8afa1c7364902f0b98b4d5ce3e46314972a3fbaca23c4b |
    Then sponsors-agent-copy-and-index-link: the route ranking answers match these recorded digests
      | query                              | status | sha256                                                           |
      | ?goal=choose&use_case=content-site | 200    | 87485d69f3d77af61641111e82c1d7c89d153662c5bc2df45d47c1f47e593df0 |
      | ?goal=choose&use_case=web-product  | 200    | 6530b2db378c05eec19a93c5834106b4a986b3617e71f6b5384edd5b8a02c14a |
    Then sponsors-agent-copy-and-index-link: the recommendation instructions section of the agent index matches this recorded digest "fa8eb30ff47c3975b24a314ba050212f3c180bbe06df64397623df62a25a764c"

  Scenario: 6. The public sponsors page route and sitemap entry are unchanged
    Then sponsors-agent-copy-and-index-link: the sponsorship link target is the built sponsors page listed once in the sitemap
