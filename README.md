# Lauren Salerno's website

## Update the site

Go to https://app.pagescms.org and sign in with GitHub. Pick this repository, change what you want
and press **Save**. The live site updates a few minutes later.

| In the menu | What it changes |
|---|---|
| **Project order** | Drag to rearrange the homepage |
| **Projects** | Text, images, clips and slideshows. Use the button at the top to add one |
| **Flower project** | The project behind the purple flower |
| **About** | Bio, awards, job title, email and links |
| **Site details** | Browser tab title, search description and footer |

After adding a project, add it to **Project order** too. Until you do, it sits at the end of the list.

**Images:** upload the largest version you have, up to 20 MB, as JPG, PNG, WebP or AVIF. Smaller
sizes for phones are made for you. Images and clips in 16:9 always fill the whole column.

**Clips:** MP4 or MOV, up to 20 MB. Large ones are compressed. Sound is removed unless you
turn on **Sound** for that clip; it still starts muted, and visitors turn the volume on in the controls. For a file
over 20 MB, export it smaller first.

## If a change doesn't show up

Open the **Actions** tab on GitHub. A green tick means it published, so refresh the page. A red
cross means something needs fixing, and your live site stays as it was. Click it, then
**Build the site**, to see which project and file caused it.

To undo a change, open the entry in Pages CMS and put the old text back, or revert the commit in
GitHub Desktop's History tab and push.

## Change the design

| File | What it's for |
|---|---|
| `site/style.css` | Colours, type, spacing and layout. The settings are at the top |
| `site/script.js` | Opening projects, slideshows, the light box |
| `site/trail.js` | The image tail behind the cursor. Settings are at the top |
| `build.mjs` | Turns the content into the finished page |
| `.pages.yml` | The forms you see in Pages CMS |
| `.github/workflows/publish.yml` | Publishes the site after every save |

If you edit files on your computer, choose **Fetch** and **Pull** in GitHub Desktop first, so you have
the changes made in Pages CMS.

To see the site on your own computer, install Node.js and ffmpeg, run `npm install` once, then
`npm run build`, and open `dist/index.html`.

## The font

The site uses PP Fragment Sans, with permission from Pangram Pangram for this portfolio. Never add the
font file to this repository, because anyone could download it here. It is stored in two private
GitHub secrets, `PP_FONT_1` and `PP_FONT_2` (**Settings > Secrets and variables > Actions**), and
`build.mjs` puts it into the finished site. Without them, the site uses Schibsted Grotesk.
