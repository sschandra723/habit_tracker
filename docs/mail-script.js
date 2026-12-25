// Sends the emails for "Forgot your password?" from a Google account of yours.
// "Sending email" in the README says how to set it up.

function doPost(request) {
    const mail = JSON.parse(request.postData.contents);
    const key = PropertiesService.getScriptProperties().getProperty("KEY");
    if (!key || mail.key !== key) return answer("That isn't the key.");
    MailApp.sendEmail({ to: mail.to, subject: mail.subject, body: mail.text, htmlBody: mail.html, name: "HabitTracker" });
    return answer("sent");
}

const answer = (text) => ContentService.createTextOutput(text);
