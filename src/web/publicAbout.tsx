import type { ReactNode } from 'react'

const Source = ({ href, children }: { href: string; children: string }) => (
  <a href={href} target="_blank" rel="noreferrer">{children}</a>
)

/** What each public spot is and where its lines are known from, by the spot's name. */
export const PUBLIC_ABOUT: Record<string, ReactNode> = {
  Meisterstein: (
    <>
      <p>Das jährliche Highline-Festival des Deutschen Slacklineverbands, in einem Steinbruch bei Winterberg.</p>
      <p>Nach dem Riggingplan des Festivals platziert und ans Gelände angepasst. Die Enden können einige Meter danebenliegen.</p>
      <p><Source href="https://deutscherslacklineverband.org/meistersteinfestival/">Festivalseite</Source></p>
    </>
  ),
  'Okertal, September 2025': (
    <>
      <p>
        Zwei Lines von der Halleschen Hütte im Harz: 780 m Polyester zum Großen Romke, danach rund 1400 m zur
        Feigenbaumklippe, laut Berichten die längste Highline Deutschlands.
      </p>
      <p>Belegt sind nur die Felsen. Die genauen Anker und die 1,5 m hohen A-Frames sind geschätzt.</p>
      <p>
        <Source href="https://slacklinebremen.de/deutscher-highline-rekord-1400-meter/">Slacklining Bremen</Source>
        {' · '}
        <Source href="https://slacklinemittelhessen.de/zwei-neue-deutsche-highline-rekorde-im-harz-marburger-dabei/">Slackline Mittelhessen</Source>
      </p>
    </>
  ),
  'Wendelstein, September 2020': (
    <>
      <p>
        Vom Felsen unter dem Wendelsteinkircherl zum Gipfel der Kesselwand, laut Berichten rund 500 m lang und
        damals die längste Highline Deutschlands.
      </p>
      <p>Die Anker sind nach den Berichten und ihren Fotos geschätzt.</p>
      <p>
        <Source href="https://www.lukas-irmler.com/2020-wendelstein/">Lukas Irmler</Source>
        {' · '}
        <Source href="http://outdoor-presse.blogspot.com/2020/09/neue-highline-am-wendelstein.html">Outdoor-Presse</Source>
      </p>
    </>
  ),
  'Hohnstein, August 2019': (
    <>
      <p>
        Von der Aussicht auf dem Hockstein über das Polenztal zum Felsen unter der Burg Hohnstein, laut Berichten
        360 m lang und 110 m hoch. Aufgebaut zum Elbsandstein Boulder Cup.
      </p>
      <p>Nach veröffentlichten Fotos platziert. Die Enden können rund 10 m danebenliegen.</p>
      <p>
        <Source href="https://www.konnektonauten.de/projects/">Konnektonauten</Source>
        {' · '}
        <Source href="https://www.vogels-perspektiven.de/video/slackline-rekord-%C3%BCber-dem-polenztal/">Vogels Perspektiven</Source>
      </p>
    </>
  ),
  'Geierlay, Mai 2025': (
    <>
      <p>
        Vier Lines neben der Hängeseilbrücke Geierlay im Hunsrück: drei mit 320 m und eine mit 656 m, laut
        Berichten damals die längste Highline Deutschlands.
      </p>
      <p>
        Grob geschätzt: Die Berichte nennen nur die Hänge und die Längen, Fotos zeigen die Seite der Brücke. Die
        Enden können mehrere zehn Meter danebenliegen.
      </p>
      <p>
        <Source href="https://slacklinemittelhessen.de/neuer-deutscher-highline-langenrekord-aufgestellt-geierlay-goes-high-2025/">Slackline Mittelhessen</Source>
        {' · '}
        <Source href="https://www.slackline-koeln.org/2025/05/09/rekord-auf-deutschlands-laengster-highline-geierlay-goes-high/">Slackline Köln</Source>
      </p>
    </>
  ),
  'Löbejün, Sommersonnenwende 2025': (
    <>
      <p>Sieben Lines im Aktienbruch, einem alten Steinbruch, der heute Klettergebiet ist.</p>
      <p>
        Nach ungefähren Karteneinträgen platziert und um einige Meter an die Felskante verschoben. Die Tal-Line
        und alle A-Frame-Höhen sind aus dem Gedächtnis.
      </p>
      <p>
        <Source href="https://ig-klettern-halle.de/verein/sommersonnenwende/554-sommersonnenwende-2025">IG Klettern Halle/Löbejün</Source>
      </p>
    </>
  ),
  'Bergfest Brandenburg, Juli 2026': (
    <>
      <p>
        Zwei Lines mit rund 100 m vom Turm der Friedenswarte zum Weinberg auf dem Marienberg, aufgebaut zum
        Bergfest 2025 und 2026. „Links“ und „rechts“ gelten vom Turm aus gesehen.
      </p>
      <p>
        Am Turm hängen sie zwischen dem zweiten und dritten Ring von oben. Unter dem Weinberg liegt ein
        Trinkwasserspeicher, deshalb laufen die Anker je 70 m weiter bis zu zwei Bäumen am Fuß des Hügels.
      </p>
      <p>
        Nach veröffentlichten Fotos platziert. Die Enden können einige Meter danebenliegen, die Höhe am Turm
        und die A-Frames sind geschätzt.
      </p>
      <p>
        <Source href="https://slacklineverein-berlin.org/2026/07/03/bergfest-2026-wieder-hoch-hinaus-auf-dem-marienberg/">Slackline Berlin</Source>
        {' · '}
        <Source href="https://www.stadt-brandenburg.de/presse/grosses-lob-fuer-3-bergfest">Stadt Brandenburg</Source>
      </p>
    </>
  ),
  'Leipzig-Grünau, Juni 2026': (
    <>
      <p>
        „Grünau verbindet“: drei Lines zwischen elfgeschossigen Wohnhäusern an der Stuttgarter Allee und der
        Breisgaustraße, rund 33 m hoch, die längste 290 m. Aufgebaut vom Slacknetz Leipzig mit der
        Wohnungsgenossenschaft WOGETRA zum 50. Geburtstag des Stadtteils und zur Eröffnung des Grünauer
        Kultursommers am 13.06.2026.
      </p>
      <p>
        An die Dachkanten gesetzt. Die Enden können einige Meter danebenliegen, die
        Höhe der A-Frames ist geschätzt.
      </p>
      <p>
        <Source href="https://www.leipzig.de/newsarchiv/news/gruenauer-kultursommer-eroeffnet-mit-stadtteilfest-und-spektakulaerer-highline-aktion">Stadt Leipzig</Source>
        {' · '}
        <Source href="https://www.wogetra.de/kultursommer-gruenau/">WOGETRA</Source>
        {' · '}
        <Source href="https://gruenauer-kultursommer.de/gruenauer-wirds-nicht-das-war-der-gruenauer-kultursommer-2026/">Grünauer Kultursommer</Source>
      </p>
    </>
  ),
  'Bremen, HOEG 2022–2025': (
    <>
      <p>
        Drei Lines zum HOEG-Sommerfest in der Bremer Innenstadt: rund 80 m hoch zwischen den Domtürmen (2022 und 2025),
        rund 60 m hoch vom Nordturm des Doms zur Kirche Unser Lieben Frauen (2023 und 2025) und rund 20 m hoch über
        den Domshof, vom Manufactum-Dach zum Dachturm des Neuen Rathauses (2022).
      </p>
      <p>
        Nach veröffentlichten Fotos und Höhenangaben platziert, die Enden können einige Meter danebenliegen. Für die
        Line zur Liebfrauenkirche nennt der Verein 160 m, zwischen den Türmen sind es hier 128 m.
      </p>
      <p>
        <Source href="https://slacklinebremen.de/projekte/">Slacklining Bremen</Source>
        {' · '}
        <Source href="https://slacklinebremen.de/jahresbericht-2023/">Jahresbericht 2023</Source>
        {' · '}
        <Source href="https://www.weser-kurier.de/bremen/ueber-dem-domshof-slackliner-zeigen-auf-dem-hoeg-city-fest-ihre-tricks-doc7lowpesnsk3ncbvq43f">Weser-Kurier</Source>
        {' · '}
        <Source href="https://www.slackline-koeln.org/2025/07/11/slackline-koeln-auf-dem-hoeg-in-bremen/">Slackline Köln</Source>
      </p>
    </>
  ),
}
