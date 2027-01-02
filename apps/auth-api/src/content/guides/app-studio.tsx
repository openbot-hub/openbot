import { ArticleImage } from "../../components/content/ArticleMedia";
import startScreen from "./media/app-studio/1-start.png";
import shareWindow from "./media/app-studio/2-picnic-live.png";
import picnicAnswers from "./media/app-studio/3-picnic-answers.png";

const GUIDE_TITLE = "How to Build an App for Your Team With App Studio";

export function AppStudioGuide() {
  return (
    <>
      <p>
        You are organizing a team picnic. You need to know who is coming, how many guests they bring and who brings
        what. A long chat thread loses half of it.
      </p>
      <p>
        In App Studio you can describe a small app for this and OpenBot builds it. You don't write code. By the end of
        this guide you have a sign-up page with a form whose answers are not shown on the page, a shared list and a link
        to send to your team.
      </p>
      <p>App Studio is experimental. Expect some rough edges.</p>
      <h2>What you can build</h2>
      <p>A picnic is only the example. The same steps work for:</p>
      <ul>
        <li>a sign-up for volunteer shifts,</li>
        <li>a request form for a small service, such as bike repairs,</li>
        <li>a team lunch vote,</li>
        <li>a class quiz with a leaderboard,</li>
        <li>a habit or budget tracker for yourself,</li>
        <li>a game you play with friends.</li>
      </ul>
      <p>
        For ideas, open <strong>Explore</strong>. It lists apps that other people made. You can try them and remix the
        ones whose makers allow it.
      </p>
      <h2>Before you start</h2>
      <ul>
        <li>Use OpenBot on your computer or in the web app.</li>
        <li>Connect an AI provider, the service whose model does the work, such as Claude or ChatGPT.</li>
        <li>
          Open <strong>App Studio</strong> in the left bar. It may be under <strong>More</strong>.
        </li>
        <li>Sign in to OpenBot, so you can publish the app.</li>
      </ul>
      <p>
        If you don't see App Studio on a shared server, ask an owner or admin to update the server and check{" "}
        <strong>Server settings → Experimental → App Studio</strong>.
      </p>
      <h2>1. Describe the whole job</h2>
      <p>
        A new app starts with the question <strong>What app do you want to make?</strong> Say who the app is for and
        what you need to know at the end. Change the details and send this:
      </p>
      <blockquote>
        <p>
          Make a sign-up page for our team picnic on Saturday, June 12, at Green Park, from 2 pm.
          <br />
          People enter their name, say if they are coming, and how many guests they bring.
          <br />
          Do not show these answers on the page.
          <br />
          Below the form, add a list everyone can see: what each person brings.
          <br />
          Make it easy to use on a phone.
        </p>
      </blockquote>
      <ArticleImage
        src={startScreen}
        alt="The App Studio start screen with an input box and four starter apps."
        width={1280}
        height={715}
        mountOn={GUIDE_TITLE}
      />
      <p>
        The important part is to say what the page shows and what it does not. It decides what comes to you as form
        answers, and what the whole team can read.
      </p>
      <p>You can attach a logo or a photo with the paper clip.</p>
      <h2>2. Try it as a guest</h2>
      <p>
        App Studio builds a first version and tests it. This can take a few minutes. If the app is not next to the chat,
        select <strong>Open</strong>. Then:
      </p>
      <ul>
        <li>fill in the form and send it,</li>
        <li>add something to the list,</li>
        <li>check that the date and place are right.</li>
      </ul>
      <p>
        Answers you send while trying it in App Studio are marked <strong>Test</strong>.
      </p>
      <h2>3. Improve it by chatting</h2>
      <p>Say what to change, one or two things at a time. For example:</p>
      <blockquote>
        <p>
          Add a countdown to the picnic at the top.
          <br />
          Let people choose food, drinks or games when they add to the list.
          <br />
          Show a short thank-you after someone signs up.
        </p>
      </blockquote>
      <p>
        To change one part, select <strong>Point at something to change it</strong> above the app, click the part and
        say what you want.
      </p>
      <p>
        If a change makes things worse, select <strong>⋯</strong>, then <strong>History</strong>. Select an older
        version to try it, then <strong>Go back to version</strong> with its number.
      </p>
      <h2>4. Publish it for your team</h2>
      <p>
        Select <strong>Share</strong> above the app. For a team page, leave <strong>Show in Explore</strong> off,
        because Explore is a public list. Leave <strong>Allow remixes</strong> off unless you want others to copy the
        app. Then select <strong>Publish</strong>. People who get the link use the app in a web browser, without
        OpenBot.
      </p>
      <p>
        After publishing, check <strong>Monthly usage</strong> in the same window. On a shared server, only owners and
        admins see it. The form and the shared list count toward it. <strong>Free</strong> uses no credits. It draws on
        one small monthly amount for your whole account. <strong>Small</strong>, <strong>Medium</strong> and{" "}
        <strong>Large</strong> can use up to 25, 100 or 500 credits. When the limit is reached, the form and the list
        pause until the next month or until you choose a larger size.
      </p>
      <ArticleImage
        src={shareWindow}
        alt="The share window for Team Picnic, marked Live, with its link, the Explore and remix switches and the monthly usage sizes."
        width={1280}
        height={715}
        mountOn={GUIDE_TITLE}
      />
      <p>
        Open the link yourself first. Check the form and the list the way your team sees them. A form you send from the
        link counts as a real answer, not a test. Before you send the link to anyone, select <strong>Delete all</strong>{" "}
        in <strong>Answers</strong> and ask the chat to clear the shared list.
      </p>
      <p>
        Then select <strong>Copy link</strong> and send it, or show the QR code. After a change, open the share window
        again and select <strong>Update live site</strong>. Your team keeps the same link.
      </p>
      <p>
        If the window says <strong>All site slots are in use</strong>, stop sharing another app or page, or add a slot
        for 5 credits if the window offers it.
      </p>
      <h2>5. Read the answers</h2>
      <p>
        <strong>Answers</strong> appears above your app after the first one arrives. <strong>Summary</strong> counts
        choices, for example how many people said yes. <strong>All answers</strong> shows each one. For a total, such as
        all guests, select <strong>Download</strong>, open the file in a spreadsheet and add up the column. Leave out
        rows marked <strong>Test</strong>.
      </p>
      <ArticleImage
        src={picnicAnswers}
        alt="Answers from Team Picnic with four names and a count of who is coming."
        width={1280}
        height={715}
        mountOn={GUIDE_TITLE}
      />
      <p>OpenBot collects the answers onto your computer or server while it runs there.</p>
      <p>You can also ask in the app's chat:</p>
      <blockquote>
        <p>Who is coming, how many people in total, and what is each person bringing?</p>
      </blockquote>
      <p>Check the numbers against the downloaded file before you order anything.</p>
      <h2>6. Use it again</h2>
      <p>
        For the next event, ask for the changes in the same app, such as a new date and place. Select{" "}
        <strong>Delete all</strong> in <strong>Answers</strong> when you no longer need the old replies, and ask the
        chat to clear the shared list. Then publish the change with <strong>Update live site</strong>.
      </p>
      <p>
        To let a colleague organize their own event, turn on <strong>Allow remixes</strong> in the share window. They
        paste your link into App Studio and get a copy to change. Your app stays the same.
      </p>
      <h2>What App Studio is not for</h2>
      <ul>
        <li>
          <strong>Connecting other services.</strong> The app doesn't send email, take payments or write to your
          calendar.
        </li>
        <li>
          <strong>Accounts and passwords.</strong> Visitors don't sign in, so someone can answer twice or use another
          name. Don't ask for passwords or card numbers.
        </li>
        <li>
          <strong>A protected list.</strong> Anyone with the link can add, change or remove items in a shared list.
        </li>
        <li>
          <strong>Big crowds on a small size.</strong> Heavy use reaches the monthly limit, and the form, shared list,
          scores and game rooms pause.
        </li>
      </ul>
      <h2>What to know about your data</h2>
      <p>
        <strong>Your AI provider sees your work.</strong> It gets your requests and the files it needs. When App Studio
        tests an app, the provider also receives images of it, its visible text and error messages.
      </p>
      <p>
        <strong>Answers can reach your AI provider too.</strong> You, people with access to the project and the app's
        agent can read them. Ask only for what you need.
      </p>
      <p>
        <strong>The shared list is public to anyone with the link.</strong> So are scores. Form answers are not shown on
        the page, but like the list they go through Cloudflare. Tell your team before they type.
      </p>
      <p>
        <strong>The app itself is public to anyone with the link.</strong> OpenBot publishes it on openbot.site. If you
        allow remixes, its source files are published too. If you turn on <strong>Show in Explore</strong>, anyone can
        find the app there, with your name.
      </p>
      <p>
        <strong>An agent does the work on your computer or server.</strong> It works with <strong>Full access</strong>,
        so it isn't limited to the app's folder, and App Studio has no setting to change that. It also has Computer Use,
        which lets an agent control apps on the computer, and it can use connected apps that are open to all agents.
      </p>
      <p>
        <strong>The link has no end date.</strong> It works until you select <strong>Stop sharing</strong>, delete the
        app or delete your account. Stop sharing also deletes the shared list. Answers you already got stay in your
        project.
      </p>
      <h2>Frequently asked questions</h2>
      <h3>Do I need to know how to code?</h3>
      <p>No. You describe what you want and try the result.</p>
      <h3>Can people use it on a phone?</h3>
      <p>Yes. The link opens in any web browser. You make and change apps in the desktop app or the web app.</p>
      <h3>Can I keep a copy?</h3>
      <p>
        Select <strong>⋯</strong>, then <strong>Export for web</strong> to download a browser app as one HTML file. The
        file does not collect answers or keep the shared list. Those work through the shared link. In the desktop app,{" "}
        <strong>Save to my computer</strong> is there too for apps made on that computer.
      </p>
      <h3>What happens if I delete an app?</h3>
      <p>
        It removes the app, its chat, its saved data, its answers, all its versions and its link. You can't undo this.
        On a shared server, only owners and admins can delete apps.
      </p>
    </>
  );
}
