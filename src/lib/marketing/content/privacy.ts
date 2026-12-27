import { h3, legal, p, table, ul, type LegalDocument } from "../legal";

/**
 * Every statement here describes what the app does today. If you change what
 * is collected, who receives it or how long it's kept, change this too.
 */
export const privacy: LegalDocument = {
  title: "Privacy Policy",
  description: "What Wexley collects about candidates, hiring teams and visitors, why, who receives it, how long it's kept, and how to have it deleted.",
  path: "/privacy",
  summary: [
    "If you applied for a job, the company you applied to decides what happens to your application. Wexley handles it for them.",
    "AI reads your resume once, to fill in the form for you, and can help a company write you feedback. It never scores or ranks you.",
    "We don't sell personal information or use it for advertising.",
    "You can delete your account yourself, and ask any company you applied to through Wexley to delete your data.",
  ],
  sections: [
    {
      id: "who-we-are",
      title: "Who we are",
      blocks: [
        p(
          `Wexley is hiring software run by ${legal.entity}, ${legal.address} ("Wexley", "we"). Companies use it to publish jobs, receive applications and run interviews. This policy covers wexleyhq.com, the careers pages we host for those companies, and the candidate portal.`,
        ),
        p("Our role depends on whose data it is:"),
        ul(
          "**Applications.** The company you apply to decides why and how your application is used. It's the “controller” (or “business”), and we're its “processor” (or “service provider”). Its own privacy notice applies too.",
          "**Accounts, billing, demo requests and this website.** We decide how this is used, so we're the controller.",
        ),
      ],
    },
    {
      id: "what-we-collect",
      title: "What we collect",
      blocks: [
        h3("If you apply for a job"),
        ul(
          "Your name, email address, phone number, location and links, such as LinkedIn or a portfolio.",
          "Your resume, the text in it, and the details read from it, such as work history and skills.",
          "Your answers to the company's questions, and how you found the job.",
          "Your interview responses, including times you pick and any note you add, and your reason for withdrawing if you give one.",
          "Answers to voluntary questions about gender, race or ethnicity, veteran status and disability, if the company asks and you choose to answer. These are kept apart from your application. The company's owners and admins can only see totals, never your answers.",
          "What the company's team records about your application, such as its stage, notes and interview scorecards, and any feedback it sends you.",
          "Whether you've asked a company to keep you in mind for other roles, and any invitation it sends you because of that.",
        ),
        h3("If you follow your applications in the candidate portal"),
        ul("The email address you sign in with. We use it to find the applications you sent."),
        h3("If you use Wexley to hire"),
        ul(
          "Your name, email address and role, and a password if you set one. It's stored only in hashed form.",
          "What you add to your workspace: jobs, notes, scorecards, interviews, saved views and branding.",
          "Your plan and subscription status. Stripe collects your card details; we never receive them.",
        ),
        h3("If you ask for a demo"),
        ul(
          "Your name, work email, company, job title, and what you tell us about your hiring.",
          "How you reached us: the page you first landed on, the site that sent you, and any campaign tags in the link.",
        ),
        h3("Automatically"),
        ul(
          "Your IP address when you apply or ask for a demo, to stop abuse. We store only a scrambled (keyed hash) version, for about two days.",
          "Signals from your browser, read by Cloudflare Turnstile to tell people from bots when you apply or ask for a demo.",
          "Server logs kept by our hosting providers, which include IP addresses and pages requested.",
        ),
        p(
          "On our website, sign-up, company careers pages and a few account screens, we use Google Analytics to count visits and steps such as creating an account or sending an application. Google receives the page address and title, the site that sent you, what you click, details of your browser and device, and your rough location. We don't send it your name, email address or anything you type, and we don't use it for advertising. It doesn't run on candidate records, the candidate portal or invitation links.",
        ),
      ],
    },
    {
      id: "how-we-use-it",
      title: "How we use it",
      blocks: [
        table(
          ["Why", "Legal basis, where one is required"],
          ["To deliver applications to the company you chose and run its hiring process", "The company's instructions. The company is responsible for its own legal basis."],
          ["To run accounts, workspaces and the candidate portal", "Performing our contract with you"],
          ["To send emails about applications, interviews, invitations and sign-in", "Performing our contract with you, or the company's instructions"],
          ["To take payment and keep billing records", "Performing our contract, and our legal obligations"],
          ["To answer demo requests and see which campaigns work", "Our legitimate interest in selling Wexley"],
          ["To prevent spam, fraud and abuse", "Our legitimate interest in keeping Wexley safe"],
        ),
        p("We don't use applications for our own purposes, and we don't build profiles of candidates across companies."),
      ],
    },
    {
      id: "ai",
      title: "How we use AI",
      blocks: [
        p(
          "When you upload a resume, we send it to Claude, an AI model made by Anthropic, along with any of the job's questions that a resume could answer. Claude picks out details and fills in the form. You check and can change everything before you send it.",
        ),
        p(
          "If a company turns you down after an interview, its team can ask Claude to help write feedback for you. Claude gets the job title, the areas the team picked, such as communication, and what the team typed about the interview. We don't send it your name, resume or scorecards. Someone on the team has to read and approve the note before it's sent, and it tells you that AI helped.",
        ),
        ul(
          "Claude doesn't score, rank or recommend candidates, and no decision about you is made by AI in Wexley.",
          "Each resume is read once.",
          "Your answers to voluntary questions about gender, race, veteran status or disability are never sent to AI.",
          "Under Anthropic's commercial terms, it doesn't use this data to train its models by default.",
          "AI is optional. You can apply without uploading a resume, and fill in the form yourself.",
        ),
        p("More in [Responsible AI](/responsible-ai)."),
      ],
    },
    {
      id: "who-receives-it",
      title: "Who receives it",
      blocks: [
        p("**The company you apply to.** People on its team can see your application. Interviewers see only the candidates they're assigned to. A company can export or download data, and its copies are its own responsibility."),
        p("**Service providers** that run parts of Wexley for us, under contract:"),
        table(
          ["Provider", "What it does", "What it handles"],
          ["Supabase", "Database, sign-in and file storage", "Everything stored in Wexley, including resumes"],
          ["Vercel", "Hosts the website and app", "Data passing through, and server logs"],
          ["Google", "Website analytics", "Pages visited, clicks, browser and device details"],
          ["Anthropic", "Reads resumes to fill in forms, and helps teams draft feedback", "Resumes and the questions a resume could answer; for feedback, the job title and what the team wrote about the interview"],
          ["Resend", "Sends email", "Email addresses and message contents"],
          ["Stripe", "Takes payments", "Billing contact, card and payment details of paying companies"],
          ["Cloudflare", "Tells people from bots", "IP address and browser signals when you apply or ask for a demo"],
        ),
        p("**Others, rarely.** Authorities, when the law requires it; advisers such as lawyers and auditors; and a buyer, if Wexley is sold or merged, who must keep to this policy."),
        p("We don't sell personal information, and we don't share it for targeted advertising."),
      ],
    },
    {
      id: "where",
      title: "Where it's kept",
      blocks: [
        p(
          "Our database and files are stored in the United States. If you're elsewhere, your data is transferred there. For data from the European Economic Area, the United Kingdom or Switzerland, we rely on Standard Contractual Clauses.",
        ),
      ],
    },
    {
      id: "how-long",
      title: "How long we keep it",
      blocks: [
        table(
          ["What", "How long"],
          ["Applications, resumes, notes and interviews", "Until the company deletes the candidate or its workspace"],
          ["A resume you uploaded without sending the application", "24 hours, then deleted by a daily job"],
          ["Your choice to be kept in mind for other roles", "12 months, or until you turn it off"],
          ["Your account and profile", "Until you delete them"],
          ["Emails we sent", "Contents for 30 days, and a record that they were sent for a year"],
          ["Demo requests", "24 months, or until you ask us to delete them"],
          ["Billing records", "7 years, as tax law requires"],
          ["Scrambled IP addresses", "About two days"],
          ["Backups", "Deleted data can stay in backups for up to 30 days"],
        ),
        p("A company may be required by law to keep hiring records for a time, so it may not be able to delete your application right away."),
      ],
    },
    {
      id: "your-choices",
      title: "Your choices and rights",
      blocks: [
        h3("If you applied for a job"),
        ul(
          "**See and correct it.** Sign in to the [candidate portal](/candidate) with the email you applied with. You can edit an application until it's closed.",
          "**Be kept in mind for other roles, or not.** After an interview, you can tell a company in the portal that you're open to its other roles. It's off unless you turn it on, and you can turn it off at any time.",
          "**Have it deleted.** Open the application in the portal and choose “Ask this company to delete my data”. We email the company's admins, and they decide, because the application is theirs. If they don't answer, write to us and we'll pass it on again.",
          "**Delete your portal account.** Go to [Delete your account](/account/delete). Applications stay with the companies, so ask them first.",
        ),
        h3("If you use Wexley to hire"),
        ul(
          "**Delete your account** in [Settings](/dashboard/settings). Your notes and scorecards stay with the company, without your name.",
          "**Delete a workspace** in its settings, if you own it. That removes every job, candidate and file in it.",
        ),
        h3("Everyone"),
        p(
          `Depending on where you live, you may have the right to access, correct, delete or receive a copy of your data, to object to or limit how it's used, and to withdraw consent. Write to [${legal.contactEmail}](mailto:${legal.contactEmail}) and we'll answer within the time the law sets. We'll check it's you, usually by replying to the email address on file. You can have someone ask for you. We won't treat you differently for asking.`,
        ),
        p("If you're unhappy with our answer, write back and ask us to look again. You can also complain to your data protection authority or state attorney general."),
      ],
    },
    {
      id: "cookies",
      title: "Cookies and browser storage",
      blocks: [
        p("We use what the site needs, one record of how you first found us, and Google Analytics to measure how the site is used."),
        table(
          ["What", "Why", "How long"],
          ["Sign-in cookies", "Keep you signed in", "Until you sign out or your session ends"],
          ["“wexley_org” cookie", "Remembers which workspace you're in", "One year"],
          ["Google Analytics cookies (“_ga”)", "Count visits and tell returning visitors apart", "Up to two years"],
          ["Cloudflare Turnstile", "Tells people from bots on forms", "Set by Cloudflare while you use the form"],
          ["Application draft (browser storage)", "Saves what you've typed, never your resume, if you leave a form unfinished", "Seven days"],
          ["“wexley:attribution” (browser storage)", "The link that first brought you to our website. Sent to us only if you ask for a demo.", "Until you clear your browser's storage"],
        ),
      ],
    },
    {
      id: "security",
      title: "Security",
      blocks: [
        p(
          "Data is encrypted on its way to and from Wexley. Each company's data is kept apart by rules in the database itself, resumes are in private storage and opened through links that expire, and people see only what their role allows. No system is perfectly secure; if a breach affects you, we'll tell you and the authorities as the law requires. More on our [Security page](/security).",
        ),
      ],
    },
    {
      id: "children",
      title: "Children",
      blocks: [p("Wexley isn't for anyone under 18 years old. If you think a child has sent us data, write to us and we'll delete it.")],
    },
    {
      id: "changes",
      title: "Changes to this policy",
      blocks: [p("We'll post changes here and update the date at the top. If a change matters to how your data is used, we'll email account holders before it takes effect.")],
    },
    {
      id: "contact",
      title: "Contact us",
      blocks: [p(`Email [${legal.contactEmail}](mailto:${legal.contactEmail}) or write to ${legal.entity}, ${legal.address}.`)],
    },
  ],
};
