from django.http import JsonResponse, HttpResponseBadRequest
from django.views.decorators.cache import cache_page
import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

_session = requests.Session()
_adapter = HTTPAdapter(
    pool_connections=10,
    pool_maxsize=30,
    max_retries=Retry(total=2, backoff_factor=0.2, status_forcelist=[502, 503, 504])
)
_session.mount('https://', _adapter)
_session.mount('http://', _adapter)


def _get(url, **kw):
    kw.setdefault('timeout', (3, 12))
    return _session.get(url, **kw)


@cache_page(20)
def images(request):
    limit_param = request.GET.get('limit') or request.GET.get('count') or '12'
    page_param = request.GET.get('page', '1')

    try:
        limit = int(limit_param)
        page = int(page_param)
    except ValueError:
        return HttpResponseBadRequest('limit and page must be integers')

    limit = max(1, min(limit, 50))
    page = max(1, page)

    try:
        url = f'https://dog.ceo/api/breeds/image/random/{limit}'
        r = _get(url)
        r.raise_for_status()
        data = r.json()
        urls = data.get('message', [])
        items = [{'url': u, 'thumb': u} for u in urls]
        return JsonResponse({'items': items, 'page': page, 'limit': limit})
    except requests.RequestException as e:
        return JsonResponse({'error': str(e)}, status=502)

