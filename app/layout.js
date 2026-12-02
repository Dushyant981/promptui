import './globals.css';

export const metadata = { title: 'PromptUI', description: 'Describe a UI in plain English and get validated React components.' };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <nav className="topnav"><a href="/">Generator</a><a href="/blueprint">Blueprint</a></nav>
        {children}
      </body>
    </html>
  );
}
