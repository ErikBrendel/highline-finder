import { describe, expect, it } from 'vitest'
import { upstream } from './proxied.js'

describe('upstream', () => {
  it('forwards the files it names and nothing else', () => {
    expect(upstream('/sn/public.php/dav/files/S6wwnFwX7882sZm/dom1_33408_5652_2_sn_tiff.zip')).toBe(
      'https://geocloud.landesvermessung.sachsen.de/public.php/dav/files/S6wwnFwX7882sZm/dom1_33408_5652_2_sn_tiff.zip',
    )
    expect(upstream('/sn/public.php/dav/files/f6p5WLkLtJFef9b/lod1_33410_5656_2_sn_citygml.zip')).toBe(
      'https://geocloud.landesvermessung.sachsen.de/public.php/dav/files/f6p5WLkLtJFef9b/lod1_33410_5656_2_sn_citygml.zip',
    )
    expect(upstream('/chm/forests/v2/global/dinov3_global_chm_v2_ml3/chm/1202102331.tif')).toBe(
      'https://dataforgood-fb-data.s3.amazonaws.com/forests/v2/global/dinov3_global_chm_v2_ml3/chm/1202102331.tif',
    )
    const window = '&FORMAT=image/tiff&SUBSET=x(639039,639311)&SUBSET=y(5733000,5733272)'
    const st = '/ows_INSPIRE_LVermGeo_ATKIS_EL_DOM_WCS?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage&COVERAGEID='
    expect(upstream(`/st${st}Coverage1${window}`)).toBe(
      `https://geodatenportal.sachsen-anhalt.de${st}Coverage1${window}`,
    )
    expect(upstream(`/st${st}Other${window}`)).toBeNull()
    expect(upstream('/sn/public.php/dav/files/S6wwnFwX7882sZm/dgm1_33408_5652_2_sn_tiff.zip')).toBeNull()
    const he = '/raster/dom1/ows?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage&COVERAGEID=dom1&FORMAT=image/tiff'
    expect(upstream(`/he${he}&SUBSET=E(483000,483272)&SUBSET=N(5628000,5628272)`)).toBe(
      `https://inspire-hessen.de${he}&SUBSET=E(483000,483272)&SUBSET=N(5628000,5628272)`,
    )
    expect(upstream(`/he${he}`)).toBeNull()
    expect(upstream('/by/a/dom20/DOM/32650_5480_20_DOM.tif')).toBe(
      'https://download1.bayernwolke.de/a/dom20/DOM/32650_5480_20_DOM.tif',
    )
    expect(upstream('/th/hoehendaten/DOM/dom_2020-2025/dom1_32_640_5630_1_th_2020-2025.zip')).toBe(
      'https://opengeodata.thueringen.de/hoehendaten/DOM/dom_2020-2025/dom1_32_640_5630_1_th_2020-2025.zip',
    )
    expect(upstream('/chm/forests/v2/../../secret')).toBeNull()
    expect(upstream('/constructor/x')).toBeNull()
  })
})
