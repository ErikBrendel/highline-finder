import type { ReactNode } from 'react'
import { t } from './i18n.js'

const Source = ({ href, children }: { href: string; children: string }) => (
  <a href={href} target="_blank" rel="noreferrer">{children}</a>
)

/** What each public spot is and where its lines are known from, by the spot's name. */
export const publicAbout = (): Record<string, ReactNode> => ({
  Meisterstein: (
    <>
      {t(
        <>
          <p>The yearly highline festival of the German slackline association (DSV), in a quarry near Winterberg.</p>
          <p>The ends can be a few metres off.</p>
        </>,
        <>
          <p>Das jährliche Highline-Festival des Deutschen Slacklineverbands, in einem Steinbruch bei Winterberg.</p>
          <p>Die Enden können einige Meter danebenliegen.</p>
        </>,
      )}
      <p><Source href="https://deutscherslacklineverband.org/meistersteinfestival/">{t('Festival site', 'Festivalseite')}</Source></p>
    </>
  ),
  'Okertal, September 2025': (
    <>
      {t(
        <>
          <p>
            Two lines from the Hallesche Hütte in the Harz: 780 m of polyester to the Großer Romke, then about
            1400 m to the Feigenbaumklippe, reported as the longest highline in Germany.
          </p>
          <p>Only the rocks are documented. The exact anchors and the 1.5 m A-frames are estimated.</p>
        </>,
        <>
          <p>
            Zwei Lines von der Halleschen Hütte im Harz: 780 m Polyester zum Großen Romke, danach rund 1400 m zur
            Feigenbaumklippe, laut Berichten die längste Highline Deutschlands.
          </p>
          <p>Belegt sind nur die Felsen. Die genauen Anker und die 1,5 m hohen A-Frames sind geschätzt.</p>
        </>,
      )}
      <p>
        <Source href="https://slacklinebremen.de/deutscher-highline-rekord-1400-meter/">Slacklining Bremen</Source>
        {' · '}
        <Source href="https://slacklinemittelhessen.de/zwei-neue-deutsche-highline-rekorde-im-harz-marburger-dabei/">Slackline Mittelhessen</Source>
      </p>
    </>
  ),
  'Wendelstein, September 2020': (
    <>
      {t(
        <>
          <p>
            From the rock below the Wendelsteinkircherl to the summit of the Kesselwand, reported as about 500 m
            long and the longest highline in Germany at the time.
          </p>
          <p>The anchors are estimated from the reports and their photos.</p>
        </>,
        <>
          <p>
            Vom Felsen unter dem Wendelsteinkircherl zum Gipfel der Kesselwand, laut Berichten rund 500 m lang und
            damals die längste Highline Deutschlands.
          </p>
          <p>Die Anker sind nach den Berichten und ihren Fotos geschätzt.</p>
        </>,
      )}
      <p>
        <Source href="https://www.lukas-irmler.com/2020-wendelstein/">Lukas Irmler</Source>
        {' · '}
        <Source href="http://outdoor-presse.blogspot.com/2020/09/neue-highline-am-wendelstein.html">Outdoor-Presse</Source>
      </p>
    </>
  ),
  'Hohnstein, August 2019': (
    <>
      {t(
        <>
          <p>
            From the viewpoint on the Hockstein across the Polenz valley to the rock below Hohnstein castle,
            reported as 360 m long and 110 m high. Rigged for the Elbsandstein Boulder Cup.
          </p>
          <p>Placed from published photos. The ends can be about 10 m off.</p>
        </>,
        <>
          <p>
            Von der Aussicht auf dem Hockstein über das Polenztal zum Felsen unter der Burg Hohnstein, laut Berichten
            360 m lang und 110 m hoch. Aufgebaut zum Elbsandstein Boulder Cup.
          </p>
          <p>Nach veröffentlichten Fotos platziert. Die Enden können rund 10 m danebenliegen.</p>
        </>,
      )}
      <p>
        <Source href="https://www.konnektonauten.de/projects/">Konnektonauten</Source>
        {' · '}
        <Source href="https://www.vogels-perspektiven.de/video/slackline-rekord-%C3%BCber-dem-polenztal/">Vogels Perspektiven</Source>
      </p>
    </>
  ),
  'Geierlay, Mai 2025': (
    <>
      {t(
        <>
          <p>
            Four lines beside the Geierlay suspension bridge in the Hunsrück: three of 320 m and one of 656 m,
            reported as the longest highline in Germany at the time.
          </p>
          <p>
            Roughly estimated: the reports only give the slopes and the lengths, and photos show the side of the
            bridge. The ends can be tens of metres off.
          </p>
        </>,
        <>
          <p>
            Vier Lines neben der Hängeseilbrücke Geierlay im Hunsrück: drei mit 320 m und eine mit 656 m, laut
            Berichten damals die längste Highline Deutschlands.
          </p>
          <p>
            Grob geschätzt: Die Berichte nennen nur die Hänge und die Längen, Fotos zeigen die Seite der Brücke. Die
            Enden können mehrere zehn Meter danebenliegen.
          </p>
        </>,
      )}
      <p>
        <Source href="https://slacklinemittelhessen.de/neuer-deutscher-highline-langenrekord-aufgestellt-geierlay-goes-high-2025/">Slackline Mittelhessen</Source>
        {' · '}
        <Source href="https://www.slackline-koeln.org/2025/05/09/rekord-auf-deutschlands-laengster-highline-geierlay-goes-high/">Slackline Köln</Source>
      </p>
    </>
  ),
  'Löbejün, Sommersonnenwende 2025': (
    <>
      {t(
        <>
          <p>Seven lines in the Aktienbruch, an old quarry that is a climbing area today.</p>
          <p>
            Placed from approximate map entries and moved a few metres to the edge of the rock. The valley line
            and all A-frame heights are from memory.
          </p>
        </>,
        <>
          <p>Sieben Lines im Aktienbruch, einem alten Steinbruch, der heute Klettergebiet ist.</p>
          <p>
            Nach ungefähren Karteneinträgen platziert und um einige Meter an die Felskante verschoben. Die Tal-Line
            und alle A-Frame-Höhen sind aus dem Gedächtnis.
          </p>
        </>,
      )}
      <p>
        <Source href="https://ig-klettern-halle.de/verein/sommersonnenwende/554-sommersonnenwende-2025">IG Klettern Halle/Löbejün</Source>
      </p>
    </>
  ),
  'Bergfest Brandenburg, Juli 2026': (
    <>
      {t(
        <>
          <p>
            Two lines of about 100 m from the Friedenswarte tower to the vineyard on the Marienberg, rigged for the
            Bergfest in 2025 and 2026. &ldquo;Links&rdquo; (left) and &ldquo;rechts&rdquo; (right) are as seen from
            the tower.
          </p>
          <p>
            At the tower they hang between the second and third ring from the top. There is a drinking water
            reservoir under the vineyard, so each anchor runs on for 70 m to two trees at the foot of the hill.
          </p>
          <p>
            Placed from published photos. The ends can be a few metres off, and the height at the tower and the
            A-frames are estimated.
          </p>
        </>,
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
        </>,
      )}
      <p>
        <Source href="https://slacklineverein-berlin.org/2026/07/03/bergfest-2026-wieder-hoch-hinaus-auf-dem-marienberg/">Slackline Berlin</Source>
        {' · '}
        <Source href="https://www.stadt-brandenburg.de/presse/grosses-lob-fuer-3-bergfest">Stadt Brandenburg</Source>
      </p>
    </>
  ),
  'Leipzig-Grünau, Juni 2026': (
    <>
      {t(
        <>
          <p>
            &ldquo;Grünau verbindet&rdquo; (Grünau connects): three lines between eleven-storey apartment blocks on
            Stuttgarter Allee and Breisgaustraße, about 33 m high, the longest 290 m. Rigged by Slacknetz Leipzig
            with the housing cooperative WOGETRA for the district&rsquo;s 50th birthday and the opening of the
            Grünauer Kultursommer on 13.06.2026.
          </p>
          <p>Set on the roof edges. The ends can be a few metres off, and the height of the A-frames is estimated.</p>
        </>,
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
        </>,
      )}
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
      {t(
        <>
          <p>
            Three lines for the HOEG summer festival in the centre of Bremen: about 80 m high between the cathedral
            towers (2022 and 2025), about 60 m high from the cathedral&rsquo;s north tower to the church Unser Lieben
            Frauen (2023 and 2025), and about 20 m high across the Domshof, from the Manufactum roof to the roof
            tower of the New Town Hall (2022).
          </p>
          <p>
            Placed from published photos and heights, the ends can be a few metres off. For the line to the
            Liebfrauenkirche the club gives 160 m; between the towers it is 128 m here.
          </p>
        </>,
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
        </>,
      )}
      <p>
        <Source href="https://slacklinebremen.de/projekte/">Slacklining Bremen</Source>
        {' · '}
        <Source href="https://slacklinebremen.de/jahresbericht-2023/">{t('Annual report 2023', 'Jahresbericht 2023')}</Source>
        {' · '}
        <Source href="https://www.weser-kurier.de/bremen/ueber-dem-domshof-slackliner-zeigen-auf-dem-hoeg-city-fest-ihre-tricks-doc7lowpesnsk3ncbvq43f">Weser-Kurier</Source>
        {' · '}
        <Source href="https://www.slackline-koeln.org/2025/07/11/slackline-koeln-auf-dem-hoeg-in-bremen/">Slackline Köln</Source>
      </p>
    </>
  ),
  'Berlin, Westhafen 2023 und 2026': (
    <>
      {t(
        <>
          <p>
            300 m long and about 40 m high over the port, from the tower of the main building to the tower of the granary: on 03.09.2023 for the port’s 100th birthday and again in September 2026.
          </p>
          <p>
            Placed from published photos and the surface model. The ends may be a few metres off.
          </p>
        </>,
        <>
          <p>
            300 m lang und rund 40 m hoch über dem Hafen, vom Turm des Hauptgebäudes zum Turm des Getreidespeichers: am 03.09.2023 zum 100. Geburtstag des Westhafens und wieder im September 2026.
          </p>
          <p>
            Nach veröffentlichten Fotos und dem Oberflächenmodell platziert, die Enden können einige Meter danebenliegen.
          </p>
        </>,
      )}
      <p>
        <Source href="https://slacklineverein-berlin.org/2023/09/09/300-meter-lange-highline-zum-100-geburtstag-des-westhafens/">Slacklineverein Berlin 2023</Source>
        {' · '}
        <Source href="https://slacklineverein-berlin.org/2026/09/19/behala-westhafen-back-on-the-longest-line-in-berlin/">Slacklineverein Berlin 2026</Source>
      </p>
    </>
  ),
  'Berlin, Jahn-Sportpark, September 2024': (
    <>
      {t(
        <>
          <p>
            Two lines between the floodlight masts of the stadium, on 28 and 29.09.2024: “Wings of Desire” (210 m) and “OKIN” (150 m), both 40 to 50 m above the stadium floor.
          </p>
          <p>
            The two eastern masts were blown up in February 2026, so “Wings of Desire” can no longer be rigged there. None of the masts is in the elevation data: the ends seem to hang in the air. They are placed at the mast heads from older aerial photos, at a height estimated from the published one.
          </p>
        </>,
        <>
          <p>
            Zwei Lines zwischen den Flutlichtmasten des Stadions, am 28. und 29.09.2024: „Wings of Desire“ (210 m) und „OKIN“ (150 m), beide 40 bis 50 m über dem Stadionboden.
          </p>
          <p>
            Die beiden östlichen Masten wurden im Februar 2026 gesprengt, „Wings of Desire“ lässt sich dort also nicht mehr aufbauen. Keiner der Masten ist in den Höhendaten: Die Enden scheinen in der Luft zu hängen. Sie sind nach älteren Luftbildern an die Mastköpfe gesetzt, die Höhe ist aus der veröffentlichten Angabe geschätzt.
          </p>
        </>,
      )}
      <p>
        <Source href="https://slacklineverein-berlin.org/2024/09/30/der-himmel-ueber-berlin/">Slacklineverein Berlin</Source>
        {' · '}
        <Source href="https://www.berliner-zeitung.de/article/sprengung-flutlichtmasten-im-jahn-sportpark-mit-verspaetung-abgerisseng-10018720">{t('Berliner Zeitung on the masts', 'Berliner Zeitung zu den Masten')}</Source>
      </p>
    </>
  ),
  'Berlin, Teufelsberg': (
    <>
      {t(
        <>
          <p>
            Short lines of about 25 m, some 15 m high, between two buildings of the former listening station: from frames on the flat roof to the steel columns below the radomes. The club has rigged up to four at a time here, among others at Halloween 2024 and at Easter 2026.
          </p>
          <p>
            Roof edge and columns are measured. Which column belonged to which frame is a guess from the photos, and it differed from time to time.
          </p>
        </>,
        <>
          <p>
            Kurze Lines von etwa 25 m, rund 15 m hoch, zwischen zwei Gebäuden der ehemaligen Abhörstation: von Frames auf dem Flachdach zu den Stahlstützen unter den Radomen. Der Verein hat hier bis zu vier gleichzeitig aufgebaut, unter anderem an Halloween 2024 und Ostern 2026.
          </p>
          <p>
            Dachkante und Stützen sind gemessen. Welche Stütze zu welchem Frame gehörte, ist nach den Fotos geschätzt und war nicht jedes Mal gleich.
          </p>
        </>,
      )}
      <p>
        <Source href="https://slacklineverein-berlin.org/2022/06/16/helloween-2022/">Slacklineverein Berlin 2022</Source>
        {' · '}
        <Source href="https://slacklineverein-berlin.org/2024/11/10/halloween-highline-party-2024/">Halloween 2024</Source>
        {' · '}
        <Source href="https://slacklineverein-berlin.org/2026/04/03/slack-bounce-connect-easter-vibes-at-teufelsberg/">{t('Easter 2026', 'Ostern 2026')}</Source>
      </p>
    </>
  ),
})
