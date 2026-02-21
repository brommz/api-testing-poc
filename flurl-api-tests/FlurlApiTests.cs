using System.Threading.Tasks;
using Xunit;
using Flurl.Http;

namespace FlurlApiTests
{
    public class FlurlApiTests
    {
        [Fact]
        public async Task GetHttpBin_Returns200()
        {
            var response = await "https://httpbin.org/get"
                .GetAsync();

            Assert.Equal(200, (int)response.StatusCode);
        }

        [Fact]
        public async Task PostJson_EchoesData()
        {
            var payload = new { name = "xunit", value = 42 };

            var json = await "https://httpbin.org/post"
                .PostJsonAsync(payload)
                .ReceiveJson<dynamic>();

            Assert.Equal("xunit", (string)json.json.name);
            Assert.Equal(42, (int)json.json.value);
        }
    }
}