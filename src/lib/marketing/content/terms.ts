import { legal, p, ul, type LegalDocument } from "../legal";

export const terms: LegalDocument = {
  title: "Terms of Service",
  description:
    "The agreement between Wexley and the companies and candidates who use it: accounts, plans and billing, hiring responsibilities, AI, and ending the service.",
  path: "/terms",
  summary: [
    "Your jobs and candidates are yours. We handle them only to run Wexley for you.",
    "You make the hiring decisions, and you're responsible for following employment law.",
    "Paid plans renew until you cancel. You can cancel or delete your workspace at any time.",
    "Candidates use Wexley for free.",
  ],
  sections: [
    {
      id: "agreement",
      title: "This agreement",
      blocks: [
        p(
          `These terms are an agreement between you and ${legal.entity} ("Wexley", "we"). You accept them by creating an account or using Wexley. If you use it for a company, you confirm you're allowed to accept for that company, and “you” means the company.`,
        ),
        p(
          "A signed order form or agreement with us comes first wherever it says something different. Sections 2 to 7 are for companies that hire with Wexley. Section 8 is for candidates. The rest is for everyone.",
        ),
      ],
    },
    {
      id: "accounts",
      title: "Accounts and workspaces",
      blocks: [
        ul(
          "Give accurate details, keep your sign-in private, and tell us promptly if you think someone else has used it.",
          "Each person needs their own account. You must be at least 18 years old.",
          "A workspace has one owner. Owners and admins decide who joins and what they can do, and you're responsible for what your team does in Wexley.",
          "The owner can delete the workspace at any time. That can't be undone.",
        ),
      ],
    },
    {
      id: "your-data",
      title: "Your data",
      blocks: [
        p(
          "You own what you and your candidates put into your workspace (“Customer Data”). You give us permission to host, process and show it only as needed to run, secure and support Wexley, as you instruct, or as the law requires.",
        ),
        p(
          "For personal data about candidates, you're the controller (or business) and we're your processor (or service provider). We don't sell this data, use it for our own purposes, or combine it with other companies' data. The [Privacy Policy](/privacy) lists the providers we use.",
        ),
        p(
          "You can export the candidates you select on the Candidates page as a spreadsheet, and download resumes one at a time. Candidates can ask you, through Wexley, to delete their data. You decide how to answer, within the time the law gives you.",
        ),
      ],
    },
    {
      id: "hiring",
      title: "Your hiring responsibilities",
      blocks: [
        p(
          "Wexley is a tool. You run the hiring process, and you're responsible for it. That includes:",
        ),
        ul(
          "following employment, anti-discrimination, pay transparency, background check and privacy laws wherever you hire;",
          "posting only real jobs, described truthfully, that you're authorized to fill;",
          "giving candidates your own privacy notice, and any notice or consent the law requires;",
          "asking only questions you're allowed to ask. The question templates and voluntary self-identification questions are starting points based on US practice, not legal advice, and may not meet every federal contractor requirement;",
          "keeping hiring records for as long as the law requires. Deleting a candidate or workspace in Wexley is permanent, so export what you must keep first.",
        ),
      ],
    },
    {
      id: "ai",
      title: "AI features",
      blocks: [
        p(
          "Wexley uses AI to read resumes and fill in application forms, which the candidate then checks, and to draft interview feedback when your team asks for it. You're responsible for the feedback you send, so read and correct a draft before you approve it. Wexley's AI doesn't score, rank or recommend candidates. AI can make mistakes, so check anything important against the resume itself. You may not present what it produces as a judgment about a candidate, or use it as the only basis for a hiring decision.",
        ),
      ],
    },
    {
      id: "billing",
      title: "Plans and payment",
      blocks: [
        ul(
          "**Plans.** The [pricing page](/pricing) describes each plan, its limits and its price. Some features need a paid plan.",
          "**Trial.** Your first paid subscription starts with a 14-day trial. Unless you cancel before it ends, we charge your payment method when it does.",
          "**Renewal.** Subscriptions are paid in advance through Stripe, and renew every month or year at the price then in effect, until you cancel.",
          "**Cancelling.** Cancel any time under Settings → Billing. You keep the plan until the end of the period you've paid for, then move to the free plan. Deleting your workspace cancels the subscription immediately instead.",
          "**Refunds.** Payments aren't refundable, including for unused time, unless the law says otherwise or we agree in writing.",
          "**Changing plans.** Stripe works out the difference for the rest of the period. If you move to a smaller plan, what you already have stays, but you can't go further over its limits.",
          "**Price changes.** We'll email you at least 30 days before a new price applies to your subscription. You can cancel before then.",
          "**Failed payments.** If we can't collect a payment after trying again, we may move your workspace to the free plan.",
          "**Taxes.** Prices don't include taxes. You pay any that apply, other than taxes on our income.",
        ),
      ],
    },
    {
      id: "acceptable-use",
      title: "Acceptable use",
      blocks: [
        p("Don't, and don't let anyone else:"),
        ul(
          "break the law, discriminate unlawfully, or collect personal data under false pretenses;",
          "post fake jobs, charge candidates to apply, or send spam;",
          "upload malware, or content you have no right to use;",
          "probe, overload or get around Wexley's security, limits or access rules. If you find a vulnerability, tell us privately;",
          "scrape Wexley, copy it, or use it to build a competing product;",
          "resell Wexley without our written agreement.",
        ),
      ],
    },
    {
      id: "candidates",
      title: "If you're a candidate",
      blocks: [
        p(
          "Applying through Wexley and using the candidate portal is free. These points, and sections 9 to 15, apply to you:",
        ),
        ul(
          "Send truthful information that's yours to share, and check what AI filled in before you submit it.",
          "Your application goes to the company you chose. That company decides who to interview and hire, and is responsible for its job posts and its process. Wexley isn't the employer, a recruiter or an agent for either of you.",
          "We can't promise an interview, a reply or a job.",
          "The [Privacy Policy](/privacy) explains how your data is handled and how to have it deleted.",
        ),
      ],
    },
    {
      id: "our-rights",
      title: "What belongs to us",
      blocks: [
        p(
          "We own Wexley, including its software, design and name. While these terms apply, you may use it for your own hiring or job search. If you send us ideas, we may use them without owing you anything.",
        ),
      ],
    },
    {
      id: "changes-to-service",
      title: "Changes to Wexley",
      blocks: [
        p(
          "We improve Wexley often, so features change. If we remove something important from a paid plan, we'll tell you first. We aim to keep Wexley available but don't promise it will never be interrupted, unless a signed agreement says so.",
        ),
      ],
    },
    {
      id: "ending",
      title: "Ending this agreement",
      blocks: [
        ul(
          "**You** can stop at any time by [deleting your account](/account/delete) or, if you own it, your workspace.",
          "**We** can suspend or close an account that breaks these terms, doesn't pay, or puts others at risk. Where we can, we'll warn you first and give you a chance to fix it.",
          "If we stop offering Wexley, we'll give you at least 60 days' notice, time to export your data, and a refund for any period you paid for but can't use.",
          "When a workspace is deleted, its data is erased. Copies can stay in backups for a limited time, as the [Privacy Policy](/privacy) explains.",
          "The sections on payment owed, ownership, disclaimers, liability, claims against us and governing law continue afterwards.",
        ),
      ],
    },
    {
      id: "disclaimers",
      title: "Disclaimers",
      blocks: [
        p(
          "Wexley is provided “as is” and “as available”. As far as the law allows, we make no warranties, express or implied, including of merchantability, fitness for a particular purpose and non-infringement. We don't promise that candidates are who they say they are, that what they submit is accurate, or that using Wexley will make your hiring comply with the law. Nothing in Wexley is legal advice.",
        ),
      ],
    },
    {
      id: "liability",
      title: "Limits on liability",
      blocks: [
        p("As far as the law allows:"),
        ul(
          "neither of us is liable to the other for lost profits, revenue, business or data, or for indirect, special, incidental, consequential or punitive damages;",
          "each side's total liability under these terms is limited to the greater of $100 and what you paid us in the 12 months before the claim.",
        ),
        p(
          "These limits don't apply to what can't be limited by law, to payments you owe, to your breach of section 7, or to either side's promise to cover claims in section 14.",
        ),
      ],
    },
    {
      id: "claims",
      title: "Claims by others",
      blocks: [
        p(
          "If you're a company, you'll defend us and pay the resulting costs if someone brings a claim against us because of your hiring decisions, your job posts, your Customer Data, or your breach of these terms. We'll do the same for you if someone claims that Wexley itself infringes their intellectual property. Whoever is covered must tell the other promptly and let them run the defense.",
        ),
      ],
    },
    {
      id: "law",
      title: "Law and disputes",
      blocks: [
        p(
          `The laws of ${legal.governingLaw} govern these terms, leaving out its conflict-of-law rules. Disputes go to the courts of ${legal.courts}, and we both accept that. If you're a consumer, you keep any rights and choice of court that your local law gives you.`,
        ),
        p("Please write to us first. Most problems can be solved quickly."),
      ],
    },
    {
      id: "general",
      title: "General",
      blocks: [
        ul(
          "**Changes to these terms.** We may update them. We'll post the new version here and, if a change is significant, email account holders at least 30 days before it applies. Using Wexley after that means you accept it.",
          "**Notices.** We'll email the address on your account. Write to us at the address below.",
          "**Transfer.** You can't transfer this agreement without our consent. We can, if Wexley is sold or reorganized.",
          "**The rest.** If part of these terms can't be enforced, the rest still applies. Not enforcing a term isn't giving it up. Neither of us is liable for delays caused by things outside our control. These terms, and anything they link to, are our whole agreement.",
        ),
        p(
          `**Contact:** [${legal.contactEmail}](mailto:${legal.contactEmail}), ${legal.entity}, ${legal.address}.`,
        ),
      ],
    },
  ],
};
